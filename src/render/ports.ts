import type { ExportFormat, ExportQuality } from "../constants";
import type { EasingLibrary, Timeline } from "../timeline";

/** The page bundle did not build. `messages` are the compiler's. */
export class BundleError extends Error {
  constructor(readonly messages: string[]) {
    super(`page bundle failed: ${messages.join("; ")}`);
    this.name = "BundleError";
  }
}

export type Bundle = { dir: string; cleanup(): void };

/** `capture`: the frame-exact page the renderer drives. `preview`: the live player a host page embeds. */
export const BUNDLE_KINDS = ["capture", "preview"] as const;
export type BundleKind = (typeof BUNDLE_KINDS)[number];

export type Bundler = { build(kind: BundleKind): Promise<Bundle> };

export const CAPTURE_FORMATS = ["png", "jpeg"] as const;
export type CaptureFormat = (typeof CAPTURE_FORMATS)[number];

export type Viewport = { width: number; height: number; scale: number };

/** A hold (delayRender) was not released in time; `retries` is how often the frame may be retried in a fresh page. */
export class FrameTimeout extends Error {
  constructor(
    readonly labels: readonly string[],
    readonly timeoutMs: number,
    readonly retries: number,
  ) {
    super(
      `a delayRender() (${labels.map((l) => `"${l}"`).join(", ")}) was not cleared after ${timeoutMs} ms`,
    );
    this.name = "FrameTimeout";
  }
}

export type PageSession = {
  load(timeline: Timeline, easings?: EasingLibrary): Promise<void>;
  seek(frame: number): Promise<void>;
  capture(format: CaptureFormat): Promise<Uint8Array>;
  close(): Promise<void>;
};

/** `any`: the page may load anything. Otherwise only the listed origins (the page server's own origin is always allowed). */
export type NetworkPolicy = "any" | readonly string[];

export type Browser = {
  open(url: string, viewport: Viewport, network: NetworkPolicy): Promise<PageSession>;
  close(): Promise<void>;
};

export type VideoSink = {
  write(frame: Uint8Array): Promise<void>;
  finish(): Promise<void>;
  abort(): void;
};

/** `width`/`height`: the exact output size; `format` decides what a part holds so the parts can be joined into that format. */
export type EncodeOptions = {
  out: string;
  fps: number;
  width: number;
  height: number;
  input: CaptureFormat;
  format: ExportFormat;
  quality: ExportQuality;
};

/** `start`/`duration` in seconds: the span of `file` that becomes the output's sound. */
export type JoinAudio = { file: string; start: number; duration: number };

export type JoinOptions = {
  format: ExportFormat;
  quality: ExportQuality;
  audio?: JoinAudio;
  signal?: AbortSignal;
};

export type Encoder = {
  open(options: EncodeOptions): VideoSink;
  /** Joins encoded parts in order into `out`, and muxes `audio` (if any) as the only audio stream. */
  join(parts: readonly string[], out: string, options: JoinOptions): Promise<void>;
};

/** `width`/`height`: the first video stream's pixel size, when the decoder reports one. `container`: the demuxer's format name(s); the codecs are the first stream of each kind. */
export type MediaInfo = {
  duration: number;
  container?: string;
  videoCodec?: string;
  audioCodec?: string;
  hasVideo: boolean;
  hasAudio: boolean;
  width?: number;
  height?: number;
};

export type FrameRequest = {
  input: string;
  dir: string;
  trimStart: number;
  seconds: number;
  fps: number;
  width: number;
};

/** Video frames of timeline assets that elements show: frame n is the source at n / fps, extracted when first asked for. */
export type AssetFrames = { file(assetId: string, frame: number): Promise<string | undefined> };

export type MediaTools = {
  /** The same tools, killing whatever they are running when `signal` aborts. */
  stoppable(signal: AbortSignal): MediaTools;
  probe(input: string): Promise<MediaInfo>;
  /** Writes `<dir>/<n>.jpg` sampled at `fps` from `trimStart`, returns how many frames were written. */
  extractFrames(request: FrameRequest): Promise<number>;
  mix(args: string[]): Promise<void>;
  /** Two-pass EBU R128 normalisation of `input` to `lufs` integrated, written to `out`; returns the measured result. */
  normalize(input: string, out: string, lufs: number): Promise<number>;
};
