import { mkdtempSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { DEFAULT_EXPORT_SETTINGS, type ExportSettings } from "../constants";
import { isRemote } from "../render/assets";
import { startPageServer } from "../render/page-server";
import {
  type Browser,
  type Bundle,
  type BundleKind,
  type Bundler,
  type CaptureFormat,
  type Encoder,
  FrameTimeout,
  type MediaTools,
  type NetworkPolicy,
  type PageSession,
} from "../render/ports";
import { type EasingLibrary, type Problem, type Timeline, validateTimeline } from "../timeline";
import { chunkRanges, partRanges } from "./chunks";
import {
  captureScale,
  exportFrames,
  outputSize,
  rangeProblems,
  withAudio,
} from "./export-settings";
import { type Prepared, prepare } from "./prepare";

export class TimelineError extends Error {
  constructor(readonly problems: Problem[]) {
    super(
      `invalid timeline: ${problems.map((p) => `${p.path || "(root)"}: ${p.message}`).join("; ")}`,
    );
    this.name = "TimelineError";
  }
}

export class RenderCancelled extends Error {
  constructor() {
    super("render cancelled");
    this.name = "RenderCancelled";
  }
}

/** `network`: the only origins render pages may reach; anything but "any" also refuses remote media, which ffmpeg would fetch by its own reading of the URL. */
export type RenderDeps = {
  bundler: Bundler;
  /** `onClosed` runs when the browser is gone, crashed or closed. */
  browser: (onClosed: () => void) => Promise<Browser>;
  encoder: Encoder;
  media: MediaTools;
  network: NetworkPolicy;
};

/** `easings`: named easings, the built-in ones when absent. */
export type RenderTarget = { assetRoot: string; scale?: number; easings?: EasingLibrary };
export type StillOptions = RenderTarget & { frame: number; format?: CaptureFormat };
/** `concurrency`: pages rendering in parallel, each encoding its own contiguous chunk. `settings`: the defaults when absent. */
export type VideoOptions = Omit<RenderTarget, "scale"> & {
  out: string;
  settings?: ExportSettings;
  concurrency?: number;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
};
export type RenderResult = { out: string; frames: number; chunks: number; ms: number };

/** One part of an export: output frames [from, to) of the timeline, encoded to its own file. */
export type PartPlan = { index: number; from: number; to: number };
export type PlanOptions = {
  settings?: ExportSettings;
  partFrames?: number;
  easings?: EasingLibrary;
};
export type PartsPlan = { parts: PartPlan[]; frames: number };
/** `parts`: any subset of a plan, so a restarted export renders only what is missing. `onPart` runs as each file is complete. */
export type PartsOptions = Omit<RenderTarget, "scale"> & {
  settings?: ExportSettings;
  parts: readonly PartPlan[];
  fileOf: (index: number) => string;
  concurrency?: number;
  onProgress?: (done: number, total: number) => void;
  onPart?: (part: PartPlan, file: string) => void | Promise<void>;
  signal?: AbortSignal;
};
/** `files`: every part's file, in plan order. */
export type JoinPartsOptions = Omit<RenderTarget, "scale"> & {
  settings?: ExportSettings;
  files: readonly string[];
  out: string;
  signal?: AbortSignal;
};

const PART_SECONDS = 10;

/** Below this a chunk is not worth a page of its own. */
const MIN_CHUNK_FRAMES = 30;
const MAX_DEFAULT_CONCURRENCY = 6;
export const defaultConcurrency = () =>
  Math.max(1, Math.min(MAX_DEFAULT_CONCURRENCY, Math.floor(availableParallelism() / 2)));

type Session = { open(): Promise<PageSession> };

/** On a timed-out hold with retries left, closes the page and tries the frame again in a fresh one, as Remotion does; returns the page that succeeded. */
export const seekWithRetries = async (
  session: Session,
  page: PageSession,
  frame: number,
): Promise<PageSession> => {
  let current = page;
  for (let attempt = 0; ; attempt++) {
    try {
      await current.seek(frame);
      return current;
    } catch (error) {
      if (!(error instanceof FrameTimeout) || attempt >= error.retries) throw error;
      await current.close();
      current = await session.open();
    }
  }
};

const blockedMedia = (timeline: Timeline, network: NetworkPolicy): Problem[] => {
  if (network === "any") return [];
  return Object.entries(timeline.assets)
    .filter(([, { src }]) => isRemote(src))
    .map(([id]) => ({ path: `assets.${id}.src`, message: "remote media is not allowed here" }));
};

/** Validates, bundles once, and drives pages per render; the only place the ports meet. */
export const createRenderService = (deps: RenderDeps) => {
  const bundles = new Map<BundleKind, Promise<Bundle>>();
  let browser: Promise<Browser> | undefined;
  /** Built once per kind; a failed build is not cached. */
  const getBundle = (kind: BundleKind = "capture") => {
    const cached = bundles.get(kind);
    if (cached) return cached;
    const built = deps.bundler.build(kind);
    bundles.set(kind, built);
    built.catch(() => {
      if (bundles.get(kind) === built) bundles.delete(kind);
    });
    return built;
  };
  /** Started once; a browser that failed to start or went away is not kept. */
  const getBrowser = () => {
    if (browser) return browser;
    const forget = () => {
      if (browser === started) browser = undefined;
    };
    const started = deps.browser(forget);
    browser = started;
    started.catch(forget);
    return started;
  };
  const mediaFor = (signal: AbortSignal | undefined) =>
    signal ? deps.media.stoppable(signal) : deps.media;

  const parse = (input: unknown, easings?: EasingLibrary): Timeline => {
    const checked = validateTimeline(input, undefined, easings);
    if (!checked.ok) throw new TimelineError(checked.errors);
    const blocked = blockedMedia(checked.timeline, deps.network);
    if (blocked.length > 0) throw new TimelineError(blocked);
    return checked.timeline;
  };

  /** One loopback server per render; every page it opens is loaded with the timeline. */
  const withSession = async <T>(
    timeline: Timeline,
    target: RenderTarget,
    media: Pick<Prepared, "frameDirs" | "assetFrames"> | undefined,
    use: (session: Session) => Promise<T>,
  ): Promise<T> => {
    const server = startPageServer({
      bundle: await getBundle(),
      timeline,
      assetRoot: target.assetRoot,
      frameDirs: media?.frameDirs,
      assetFrames: media?.assetFrames,
    });
    const viewport = { width: timeline.width, height: timeline.height, scale: target.scale ?? 1 };
    const open = async () => {
      const page = await (await getBrowser()).open(server.url, viewport, deps.network);
      try {
        await page.load(timeline, target.easings);
        return page;
      } catch (error) {
        await page.close();
        throw error;
      }
    };
    try {
      return await use({ open });
    } finally {
      server.stop();
    }
  };

  /** The validated timeline, its settings and the output frames they select. */
  const exportWindow = (
    input: unknown,
    options: { settings?: ExportSettings; easings?: EasingLibrary },
  ) => {
    const timeline = parse(input, options.easings);
    const settings = options.settings ?? DEFAULT_EXPORT_SETTINGS;
    const problems = rangeProblems(settings, timeline.durationInFrames);
    if (problems.length > 0) throw new TimelineError(problems);
    return { timeline, settings, frames: exportFrames(settings, timeline.durationInFrames) };
  };

  const planParts = (input: unknown, options: PlanOptions = {}): PartsPlan => {
    const { timeline, frames } = exportWindow(input, options);
    const size = options.partFrames ?? timeline.fps * PART_SECONDS;
    const parts = partRanges(frames.to - frames.from, size).map(([start, end], index) => ({
      index,
      from: start + frames.from,
      to: end + frames.from,
    }));
    return { parts, frames: frames.to - frames.from };
  };

  const renderParts = async (input: unknown, options: PartsOptions): Promise<void> => {
    const { timeline, settings } = exportWindow(input, options);
    const size = outputSize(timeline, settings.scale);
    const target = { ...options, scale: captureScale(settings.scale) };
    const total = options.parts.reduce((sum, part) => sum + part.to - part.from, 0);
    const prepared = await prepare(timeline, {
      assetRoot: options.assetRoot,
      scale: target.scale,
      media: mediaFor(options.signal),
      audio: false,
    });
    try {
      let done = 0;
      const queue = [...options.parts];
      const workers = Math.max(
        1,
        Math.min(queue.length, options.concurrency ?? defaultConcurrency()),
      );
      await withSession(prepared.timeline, target, prepared, (session) =>
        Promise.all(
          Array.from({ length: workers }, async () => {
            let page = await session.open();
            try {
              for (let part = queue.shift(); part; part = queue.shift()) {
                const file = options.fileOf(part.index);
                const sink = deps.encoder.open({
                  out: file,
                  fps: timeline.fps,
                  ...size,
                  input: "jpeg",
                  format: settings.format,
                  quality: settings.quality,
                });
                try {
                  for (let frame = part.from; frame < part.to; frame++) {
                    if (options.signal?.aborted) throw new RenderCancelled();
                    page = await seekWithRetries(session, page, frame);
                    await sink.write(await page.capture("jpeg"));
                    options.onProgress?.(++done, total);
                  }
                  await sink.finish();
                } catch (error) {
                  sink.abort();
                  throw error;
                }
                await options.onPart?.(part, file);
              }
            } finally {
              await page.close();
            }
          }),
        ),
      );
    } finally {
      prepared.cleanup();
    }
  };

  const joinParts = async (input: unknown, options: JoinPartsOptions): Promise<void> => {
    const { timeline, settings, frames } = exportWindow(input, options);
    const sounding = withAudio(settings);
    const prepared = await prepare(timeline, {
      assetRoot: options.assetRoot,
      scale: 1,
      media: mediaFor(options.signal),
      frames: false,
      audio: sounding,
    });
    try {
      const span = {
        start: frames.from / timeline.fps,
        duration: (frames.to - frames.from) / timeline.fps,
      };
      const sound = sounding ? prepared.audio : undefined;
      await deps.encoder.join(options.files, options.out, {
        format: settings.format,
        quality: settings.quality,
        signal: options.signal,
        audio: sound === undefined ? undefined : { file: sound, ...span },
      });
    } finally {
      prepared.cleanup();
    }
  };

  return {
    still: async (input: unknown, options: StillOptions): Promise<Uint8Array> => {
      const timeline = parse(input, options.easings);
      if (options.frame >= timeline.durationInFrames)
        throw new TimelineError([
          {
            path: "frame",
            message: `frame ${options.frame} is past the end (${timeline.durationInFrames})`,
          },
        ]);
      const prepared = await prepare(timeline, {
        assetRoot: options.assetRoot,
        scale: options.scale ?? 1,
        media: deps.media,
        still: options.frame,
      });
      try {
        return await withSession(prepared.timeline, options, prepared, async (session) => {
          let page = await session.open();
          try {
            page = await seekWithRetries(session, page, options.frame);
            return await page.capture(options.format ?? "png");
          } finally {
            await page.close();
          }
        });
      } finally {
        prepared.cleanup();
      }
    },

    planParts,
    renderParts,
    joinParts,

    /** The whole export in one call: one part per page, rendered side by side, then joined. */
    render: async (input: unknown, options: VideoOptions): Promise<RenderResult> => {
      const started = performance.now();
      const { from, to } = exportWindow(input, options).frames;
      const parts = chunkRanges(
        to - from,
        options.concurrency ?? defaultConcurrency(),
        MIN_CHUNK_FRAMES,
      ).map(([start, end], index) => ({ index, from: start + from, to: end + from }));
      const work = mkdtempSync(path.join(tmpdir(), "clavid-render-"));
      const fileOf = (index: number) => path.join(work, `part-${index}`);
      try {
        await renderParts(input, { ...options, parts, fileOf, concurrency: parts.length });
        await joinParts(input, { ...options, files: parts.map((part) => fileOf(part.index)) });
        options.signal?.throwIfAborted();
      } catch (error) {
        if (!options.signal?.aborted) throw error;
        rmSync(options.out, { force: true });
        throw new RenderCancelled();
      } finally {
        rmSync(work, { recursive: true, force: true });
      }
      return {
        out: options.out,
        frames: to - from,
        chunks: parts.length,
        ms: Math.round(performance.now() - started),
      };
    },

    probe: (file: string) => deps.media.probe(file),

    /** The live player bundle a host page embeds (same drawing code as capture). */
    previewBundle: () => getBundle("preview"),

    close: async () => {
      if (browser) await (await browser).close();
      browser = undefined;
      const built = await Promise.allSettled(bundles.values());
      bundles.clear();
      for (const bundle of built) if (bundle.status === "fulfilled") bundle.value.cleanup();
    },
  };
};

export type RenderService = ReturnType<typeof createRenderService>;
