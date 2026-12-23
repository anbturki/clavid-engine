import { readdirSync, rmSync } from "node:fs";
import { z } from "zod";
import { untrustedInput, untrustedProbe } from "../input-formats";
import type { FrameRequest, MediaInfo, MediaTools } from "../ports";

const JPEG_QUALITY = "2";
const TRUE_PEAK = -1;
const LOUDNESS_RANGE = 11;
/** loudnorm can land off target when the source's range exceeds LRA; a plain gain closes what is left. */
const LOUDNESS_TOLERANCE = 0.5;

const measuredSchema = z.object({
  input_i: z.string(),
  input_tp: z.string(),
  input_lra: z.string(),
  input_thresh: z.string(),
  target_offset: z.string(),
});
const STREAM = { video: "video", audio: "audio" } as const;
const LAST_JSON = /\{[^{}]*\}(?![\s\S]*\{)/;
const INTEGRATED = /I:\s+(-?[\d.]+) LUFS/g;

const probeSchema = z.object({
  streams: z
    .array(
      z.object({
        codec_type: z.string(),
        codec_name: z.string().optional(),
        width: z.number().optional(),
        height: z.number().optional(),
      }),
    )
    .default([]),
  format: z
    .object({ duration: z.string().optional(), format_name: z.string().optional() })
    .default({}),
});

type Output = { stdout: string; stderr: string };

const runner =
  (signal?: AbortSignal) =>
  async (command: string[], label: string): Promise<Output> => {
    signal?.throwIfAborted();
    const child = Bun.spawn(command, {
      stdout: "pipe",
      stderr: "pipe",
      signal,
      killSignal: "SIGKILL",
    });
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    if (code !== 0) throw new Error(`${label} failed (${code}): ${stderr.trim()}`);
    return { stdout, stderr };
  };

export type FfmpegMediaOptions = { ffmpeg?: string; ffprobe?: string; signal?: AbortSignal };

/** Probing, frame extraction and audio mixing with the ffmpeg/ffprobe binaries. */
export const createFfmpegMedia = (options: FfmpegMediaOptions = {}): MediaTools => {
  const { ffmpeg = "ffmpeg", ffprobe = "ffprobe" } = options;
  const run = runner(options.signal);
  return {
    stoppable: (signal) => createFfmpegMedia({ ...options, signal }),
    probe: async (input): Promise<MediaInfo> => {
      const { stdout } = await run(
        [
          ffprobe,
          "-v",
          "error",
          "-show_entries",
          "stream=codec_type,codec_name,width,height:format=duration,format_name",
          "-of",
          "json",
          ...untrustedProbe(input),
        ],
        "ffprobe",
      );
      const parsed = probeSchema.parse(JSON.parse(stdout));
      const types = new Set(parsed.streams.map((s) => s.codec_type));
      const sized = parsed.streams.find(
        (s) => s.codec_type === STREAM.video && s.width && s.height,
      );
      const codecOf = (type: string) =>
        parsed.streams.find((s) => s.codec_type === type)?.codec_name;
      return {
        duration: Number(parsed.format.duration ?? 0),
        container: parsed.format.format_name,
        videoCodec: codecOf(STREAM.video),
        audioCodec: codecOf(STREAM.audio),
        hasVideo: types.has(STREAM.video),
        hasAudio: types.has(STREAM.audio),
        width: sized?.width,
        height: sized?.height,
      };
    },
    extractFrames: async (request: FrameRequest) => {
      await run(
        [
          ffmpeg,
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-ss",
          String(request.trimStart),
          ...untrustedInput(request.input),
          "-t",
          String(request.seconds),
          "-vf",
          `fps=${request.fps},scale='min(iw,${Math.round(request.width)})':-2:flags=lanczos`,
          "-q:v",
          JPEG_QUALITY,
          "-start_number",
          "0",
          `${request.dir}/%d.jpg`,
        ],
        "frame extraction",
      );
      return readdirSync(request.dir).filter((f) => f.endsWith(".jpg")).length;
    },
    mix: async (args) => {
      await run([ffmpeg, ...args], "audio mix");
    },
    normalize: async (input, out, lufs) => {
      const target = `loudnorm=I=${lufs}:TP=${TRUE_PEAK}:LRA=${LOUDNESS_RANGE}`;
      const pass1 = await run(
        [
          ffmpeg,
          "-hide_banner",
          "-i",
          input,
          "-af",
          `${target}:print_format=json`,
          "-f",
          "null",
          "-",
        ],
        "loudness measure",
      );
      const json = LAST_JSON.exec(pass1.stderr)?.[0];
      if (!json) throw new Error("loudness measure printed no stats");
      const m = measuredSchema.parse(JSON.parse(json));
      const measured = `measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
      const leveled = `${out}.pass2.wav`;
      await run(
        [
          ffmpeg,
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-i",
          input,
          "-af",
          `${target}:${measured}`,
          "-ar",
          "48000",
          "-c:a",
          "pcm_s24le",
          leveled,
        ],
        "loudness apply",
      );
      const integrated = async (file: string) => {
        const { stderr } = await run(
          [ffmpeg, "-hide_banner", "-i", file, "-af", "ebur128=framelog=quiet", "-f", "null", "-"],
          "loudness check",
        );
        const values = [...stderr.matchAll(INTEGRATED)];
        return Number(values[values.length - 1]?.[1]);
      };
      const miss = lufs - (await integrated(leveled));
      const gain = Math.abs(miss) > LOUDNESS_TOLERANCE ? `volume=${miss.toFixed(2)}dB` : "anull";
      await run(
        [
          ffmpeg,
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-i",
          leveled,
          "-af",
          gain,
          "-c:a",
          "pcm_s24le",
          out,
        ],
        "loudness trim",
      );
      rmSync(leveled, { force: true });
      return integrated(out);
    },
  };
};
