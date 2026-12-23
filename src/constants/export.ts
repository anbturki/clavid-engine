/** What an export file is: H.264 in MP4, VP9 in WebM, or an animated GIF (no sound). */
export const EXPORT_FORMATS = ["mp4", "webm", "gif"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export const EXPORT_FORMAT: { readonly [K in ExportFormat]: K } = {
  mp4: "mp4",
  webm: "webm",
  gif: "gif",
};

/** How much detail the encoder keeps: smaller and faster first, largest and sharpest last. */
export const EXPORT_QUALITIES = ["draft", "standard", "high", "best"] as const;
export type ExportQuality = (typeof EXPORT_QUALITIES)[number];
export const EXPORT_QUALITY: { readonly [K in ExportQuality]: K } = {
  draft: "draft",
  standard: "standard",
  high: "high",
  best: "best",
};

/** Output size as a multiple of the video's own size. */
export const EXPORT_SCALE_LIMITS = { min: 0.25, max: 2 } as const;

/** A GIF plays at this frame rate whatever the video's, to keep the file small. */
export const GIF_FPS = 15;

/** `range` is frames [from, to) of the video; absent means the whole video. `audio` is ignored for GIF. */
export type ExportSettings = {
  format: ExportFormat;
  quality: ExportQuality;
  scale: number;
  range?: { from: number; to: number };
  audio: boolean;
};

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  format: EXPORT_FORMAT.mp4,
  quality: EXPORT_QUALITY.high,
  scale: 1,
  audio: true,
};
