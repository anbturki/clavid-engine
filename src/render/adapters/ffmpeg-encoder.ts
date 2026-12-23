import { rmSync, writeFileSync } from "node:fs";
import { EXPORT_FORMAT, type ExportFormat, type ExportQuality, GIF_FPS } from "../../constants";
import type { EncodeOptions, Encoder, JoinAudio, JoinOptions, VideoSink } from "../ports";

const INPUT_CODEC = { png: "png", jpeg: "mjpeg" } as const;
const QUIET = ["-y", "-hide_banner", "-loglevel", "error"];

/** The muxer each format's parts and output are written with, whatever the file is called. */
const MUXER: { readonly [K in ExportFormat]: string } = {
  mp4: "mp4",
  webm: "webm",
  gif: "matroska",
};
const OUTPUT_MUXER: { readonly [K in ExportFormat]: string } = { ...MUXER, gif: "gif" };

const H264: { readonly [K in ExportQuality]: { crf: number; preset: string } } = {
  draft: { crf: 28, preset: "veryfast" },
  standard: { crf: 23, preset: "medium" },
  high: { crf: 18, preset: "medium" },
  best: { crf: 14, preset: "slow" },
};

const VP9: { readonly [K in ExportQuality]: { crf: number; cpuUsed: number } } = {
  draft: { crf: 40, cpuUsed: 5 },
  standard: { crf: 34, cpuUsed: 4 },
  high: { crf: 30, cpuUsed: 2 },
  best: { crf: 24, cpuUsed: 1 },
};

const GIF: { readonly [K in ExportQuality]: { colors: number; dither: string } } = {
  draft: { colors: 64, dither: "bayer:bayer_scale=3" },
  standard: { colors: 128, dither: "sierra2_4a" },
  high: { colors: 256, dither: "sierra2_4a" },
  best: { colors: 256, dither: "floyd_steinberg" },
};

const AUDIO: { readonly [K in ExportFormat]: string[] } = {
  mp4: ["-c:a", "aac", "-b:a", "192k", "-ar", "48000"],
  webm: ["-c:a", "libopus", "-b:a", "128k", "-ar", "48000"],
  gif: [],
};

const scaleFilter = (options: EncodeOptions) =>
  `scale=${options.width}:${options.height}:flags=lanczos:in_range=full`;

// Screenshots are full-range sRGB; delivery is limited-range BT.709 4:2:0.
const BT709 = [
  "-pix_fmt",
  "yuv420p",
  "-color_range",
  "tv",
  "-colorspace",
  "bt709",
  "-color_primaries",
  "bt709",
  "-color_trc",
  "bt709",
];
const yuvFilter = (options: EncodeOptions) =>
  `${scaleFilter(options)}:out_range=limited:out_color_matrix=bt709,setsar=1,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709`;

const videoCodec = (options: EncodeOptions): string[] => {
  switch (options.format) {
    case EXPORT_FORMAT.mp4: {
      const { crf, preset } = H264[options.quality];
      return [
        "-c:v",
        "libx264",
        "-preset",
        preset,
        "-crf",
        String(crf),
        "-vf",
        yuvFilter(options),
        ...BT709,
      ];
    }
    case EXPORT_FORMAT.webm: {
      const { crf, cpuUsed } = VP9[options.quality];
      return [
        "-c:v",
        "libvpx-vp9",
        "-b:v",
        "0",
        "-crf",
        String(crf),
        "-deadline",
        "good",
        "-cpu-used",
        String(cpuUsed),
        "-row-mt",
        "1",
        "-vf",
        yuvFilter(options),
        ...BT709,
      ];
    }
    case EXPORT_FORMAT.gif:
      return ["-c:v", "ffv1", "-vf", `${scaleFilter(options)},setsar=1,format=bgr0`];
  }
};

export const encodeArgs = (ffmpeg: string, options: EncodeOptions): string[] => [
  ffmpeg,
  ...QUIET,
  "-f",
  "image2pipe",
  "-framerate",
  String(options.fps),
  "-c:v",
  INPUT_CODEC[options.input],
  "-i",
  "-",
  ...videoCodec(options),
  "-f",
  MUXER[options.format],
  options.out,
];

const audioInput = (audio: JoinAudio, format: ExportFormat) => [
  "-ss",
  String(audio.start),
  "-t",
  String(audio.duration),
  "-i",
  audio.file,
  "-map",
  "0:v",
  "-map",
  "1:a",
  ...AUDIO[format],
];

const gifFilter = (quality: ExportQuality) => {
  const { colors, dither } = GIF[quality];
  return `fps=${GIF_FPS},split[frames][source];[source]palettegen=max_colors=${colors}[palette];[frames][palette]paletteuse=dither=${dither}`;
};

const joinOutput = (options: JoinOptions): string[] => {
  switch (options.format) {
    case EXPORT_FORMAT.mp4:
      return ["-c:v", "copy", "-movflags", "+faststart"];
    case EXPORT_FORMAT.webm:
      return ["-c:v", "copy"];
    case EXPORT_FORMAT.gif:
      return ["-vf", gifFilter(options.quality), "-loop", "0"];
  }
};

/** A GIF never carries `audio`. */
export const joinArgs = (
  ffmpeg: string,
  list: string,
  out: string,
  options: JoinOptions,
): string[] => {
  const sound = options.format === EXPORT_FORMAT.gif ? undefined : options.audio;
  return [
    ffmpeg,
    ...QUIET,
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    list,
    ...(sound ? audioInput(sound, options.format) : []),
    ...joinOutput(options),
    "-f",
    OUTPUT_MUXER[options.format],
    out,
  ];
};

const failure = async (
  child: { exited: Promise<number>; stderr: ReadableStream<Uint8Array> },
  label: string,
) => {
  const code = await child.exited;
  if (code !== 0)
    throw new Error(`${label} exited ${code}: ${(await new Response(child.stderr).text()).trim()}`);
};

/** Frames piped into ffmpeg as an image stream, one part per chunk; parts joined with the concat demuxer (a GIF is made from its joined lossless parts). */
export const createFfmpegEncoder = (ffmpeg = "ffmpeg"): Encoder => ({
  open: (options: EncodeOptions): VideoSink => {
    const child = Bun.spawn(encodeArgs(ffmpeg, options), {
      stdin: "pipe",
      stdout: "ignore",
      stderr: "pipe",
    });
    return {
      write: async (frame) => {
        child.stdin.write(frame);
        await child.stdin.flush();
      },
      finish: async () => {
        await child.stdin.end();
        await failure(child, "ffmpeg encode");
      },
      abort: () => child.kill("SIGKILL"),
    };
  },
  join: async (parts, out, options) => {
    const list = `${out}.parts.txt`;
    writeFileSync(list, parts.map((p) => `file '${p.replaceAll("'", "'\\''")}'`).join("\n"));
    try {
      const child = Bun.spawn(joinArgs(ffmpeg, list, out, options), {
        stdout: "ignore",
        stderr: "pipe",
        signal: options.signal,
        killSignal: "SIGKILL",
      });
      await failure(child, "ffmpeg join");
    } finally {
      rmSync(list, { force: true });
    }
  },
});
