import { z } from "zod";
import {
  DEFAULT_EXPORT_SETTINGS,
  EXPORT_FORMAT,
  EXPORT_FORMATS,
  EXPORT_QUALITIES,
  EXPORT_SCALE_LIMITS,
  type ExportFormat,
  type ExportSettings,
} from "../constants";
import type { Problem } from "../timeline";

const frameNumber = (label: string) =>
  z
    .int(`the range ${label} must be a whole frame number`)
    .min(0, `the range ${label} cannot be before frame 0`);

const rangeSchema = z
  .strictObject({
    from: frameNumber("start").describe("first frame to include"),
    to: frameNumber("end").describe("frame to stop before (not included)"),
  })
  .refine((range) => range.from < range.to, {
    message: "the range must end after it starts",
    path: ["to"],
  });

/** Partial settings are accepted; every missing field takes its default. */
export const exportSettingsSchema = z.strictObject({
  format: z
    .enum(EXPORT_FORMATS, `the format must be one of ${EXPORT_FORMATS.join(", ")}`)
    .default(DEFAULT_EXPORT_SETTINGS.format)
    .describe("mp4 (plays everywhere), webm (smaller, for the web) or gif (no sound, 15 fps)"),
  quality: z
    .enum(EXPORT_QUALITIES, `the quality must be one of ${EXPORT_QUALITIES.join(", ")}`)
    .default(DEFAULT_EXPORT_SETTINGS.quality)
    .describe("draft is small and quick; best is sharpest and largest"),
  scale: z
    .number()
    .min(
      EXPORT_SCALE_LIMITS.min,
      `the size must be at least ${EXPORT_SCALE_LIMITS.min} times the video`,
    )
    .max(
      EXPORT_SCALE_LIMITS.max,
      `the size can be at most ${EXPORT_SCALE_LIMITS.max} times the video`,
    )
    .default(DEFAULT_EXPORT_SETTINGS.scale)
    .describe("output size as a multiple of the video's size, e.g. 0.5 for half, 2 for double"),
  range: rangeSchema
    .optional()
    .describe("only export frames from..to (to not included); leave out for the whole video"),
  audio: z
    .boolean()
    .default(DEFAULT_EXPORT_SETTINGS.audio)
    .describe("false leaves the sound out; a GIF never has sound"),
});

/** `legacyScale`: the older `scale` field, used only when no settings are given. */
export const exportSettingsFor = (
  settings: ExportSettings | undefined,
  legacyScale?: number,
): ExportSettings =>
  settings ?? { ...DEFAULT_EXPORT_SETTINGS, scale: legacyScale ?? DEFAULT_EXPORT_SETTINGS.scale };

export const rangeProblems = (settings: ExportSettings, durationInFrames: number): Problem[] => {
  const end = settings.range?.to;
  if (end === undefined || end <= durationInFrames) return [];
  return [
    {
      path: "settings.range.to",
      message: `the range ends at frame ${end} but the video is only ${durationInFrames} frames long`,
    },
  ];
};

export const exportFrames = (settings: ExportSettings, durationInFrames: number) =>
  settings.range ?? { from: 0, to: durationInFrames };

const even = (pixels: number) => Math.max(2, Math.round(pixels / 2) * 2);

/** Encoders for 4:2:0 video need even sides. */
export const outputSize = (size: { width: number; height: number }, scale: number) => ({
  width: even(size.width * scale),
  height: even(size.height * scale),
});

const SHARP_CAPTURE_SCALE = 2;

/** Pages are drawn at 1x for sizes up to the video's own, 2x above it; the encoder scales to the exact size. */
export const captureScale = (scale: number) => (scale <= 1 ? 1 : SHARP_CAPTURE_SCALE);

export const withAudio = (settings: ExportSettings) =>
  settings.audio && settings.format !== EXPORT_FORMAT.gif;

export const EXPORT_FILE: {
  readonly [K in ExportFormat]: { extension: string; contentType: string };
} = {
  mp4: { extension: ".mp4", contentType: "video/mp4" },
  webm: { extension: ".webm", contentType: "video/webm" },
  gif: { extension: ".gif", contentType: "image/gif" },
};

export const exportFileName = (name: string | undefined, id: string, format: ExportFormat) => {
  const { extension } = EXPORT_FILE[format];
  const base = name ?? id;
  return base.toLowerCase().endsWith(extension) ? base : `${base}${extension}`;
};
