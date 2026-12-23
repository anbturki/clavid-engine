import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { isRemote, resolveAsset } from "../render/assets";
import { type AudioSource, mixArgs } from "../render/audio-graph";
import type { AssetFrames, MediaTools } from "../render/ports";
import { type Clip, type ClipOf, isActive, parseSubtitles, type Timeline } from "../timeline";
import { createAssetFrames } from "./asset-frames";

export type FrameDir = { dir: string; count: number };
export type Prepared = {
  timeline: Timeline;
  frameDirs: Map<string, FrameDir>;
  assetFrames: AssetFrames;
  audio?: string;
  cleanup(): void;
};

/**
 * `still`: prepare only what one frame needs (no audio, one frame per active video clip).
 * `frames: false` skips video frames (a join needs only the sound); `audio: false` skips the mix.
 */
export type PrepareOptions = {
  assetRoot: string;
  scale: number;
  media: MediaTools;
  still?: number;
  frames?: boolean;
  audio?: boolean;
};

const EXTRACT_CONCURRENCY = 4;
/** Media element video frames extracted per ffmpeg run during a video render; a still extracts only its own frame. */
const ASSET_FRAME_WINDOW = 30;

const inBatches = async <T>(items: readonly T[], size: number, run: (item: T) => Promise<void>) => {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(run));
};

const readText = async (source: string) =>
  isRemote(source) ? (await fetch(source)).text() : readFileSync(source, "utf8");

const allClips = (timeline: Timeline) =>
  timeline.tracks.filter((t) => !t.hidden).flatMap((t) => t.clips);

const withSubtitleCues = async (timeline: Timeline, assetRoot: string): Promise<Timeline> => {
  const tracks = await Promise.all(
    timeline.tracks.map(async (track) => ({
      ...track,
      clips: await Promise.all(
        track.clips.map(async (clip): Promise<Clip> => {
          if (clip.kind !== "subtitle" || clip.cues || !clip.asset) return clip;
          return {
            ...clip,
            cues: parseSubtitles(await readText(resolveAsset(timeline, assetRoot, clip.asset))),
          };
        }),
      ),
    })),
  );
  return { ...timeline, tracks };
};

const frameWidth = (clip: ClipOf<"video">, timeline: Timeline, scale: number) =>
  Math.ceil((clip.box?.width ?? timeline.width) * (clip.scale ?? 1) * scale);

const audioSource = (clip: ClipOf<"audio"> | ClipOf<"video">, input: string): AudioSource => ({
  input,
  start: clip.start,
  duration: clip.duration,
  trimStart: clip.trimStart ?? 0,
  rate: clip.playbackRate ?? 1,
  volume: clip.volume ?? 1,
  volumeKeys: "keyframes" in clip ? clip.keyframes?.volume : undefined,
  fadeIn: clip.fadeIn ?? 0,
  fadeOut: clip.fadeOut ?? 0,
});

/** Everything the page and the encoder need that is not React: subtitle cues, video frames on disk, one mixed audio track. */
export const prepare = async (input: Timeline, options: PrepareOptions): Promise<Prepared> => {
  const work = mkdtempSync(path.join(tmpdir(), "clavid-prepare-"));
  const cleanup = () => rmSync(work, { recursive: true, force: true });
  try {
    const timeline = await withSubtitleCues(input, options.assetRoot);
    const clips = allClips(timeline);
    const frameDirs = new Map<string, FrameDir>();
    const assetFrames = createAssetFrames({
      timeline,
      assetRoot: options.assetRoot,
      media: options.media,
      width: Math.ceil(timeline.width * options.scale),
      window: options.still === undefined ? ASSET_FRAME_WINDOW : 1,
      dir: path.join(work, "asset-frames"),
    });
    const videos = clips
      .filter((c): c is ClipOf<"video"> => c.kind === "video" && options.frames !== false)
      .filter((c) => options.still === undefined || isActive(c, options.still));

    const jobs = videos.map((clip, index) => ({
      clip,
      dir: path.join(work, "frames", String(index)),
    }));
    await inBatches(jobs, EXTRACT_CONCURRENCY, async ({ clip, dir }) => {
      mkdirSync(dir, { recursive: true });
      const rate = clip.playbackRate ?? 1;
      const trim = clip.trimStart ?? 0;
      const fromFrame =
        options.still === undefined ? 0 : Math.floor((options.still - clip.start) * rate);
      const count = await options.media.extractFrames({
        input: resolveAsset(timeline, options.assetRoot, clip.asset),
        dir,
        trimStart: trim + fromFrame / timeline.fps,
        seconds:
          options.still === undefined ? (clip.duration * rate) / timeline.fps : 1 / timeline.fps,
        fps: timeline.fps,
        width: frameWidth(clip, timeline, options.scale),
      });
      if (count === 0)
        throw new Error(
          `video clip "${clip.id}" produced no frames (is trimStart past the end of the source?)`,
        );
      frameDirs.set(clip.id, { dir, count });
    });

    const silent = options.still !== undefined || options.audio === false;
    if (silent) return { timeline, frameDirs, assetFrames, cleanup };

    const sounding = clips.filter(
      (c): c is ClipOf<"audio"> | ClipOf<"video"> =>
        c.kind === "audio" || (c.kind === "video" && !c.muted),
    );
    const sources: AudioSource[] = [];
    for (const clip of sounding) {
      const file = resolveAsset(timeline, options.assetRoot, clip.asset);
      if ((await options.media.probe(file)).hasAudio) sources.push(audioSource(clip, file));
    }
    if (sources.length === 0) return { timeline, frameDirs, assetFrames, cleanup };
    const mixed = path.join(work, "mix.wav");
    await options.media.mix(
      mixArgs({ fps: timeline.fps, durationInFrames: timeline.durationInFrames, sources }, mixed),
    );
    const loudness = timeline.audio?.loudness;
    if (loudness === undefined) return { timeline, frameDirs, assetFrames, audio: mixed, cleanup };
    const audio = path.join(work, "mix.normalized.wav");
    await options.media.normalize(mixed, audio, loudness);
    return { timeline, frameDirs, assetFrames, audio, cleanup };
  } catch (error) {
    cleanup();
    throw error;
  }
};
