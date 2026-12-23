import { z } from "zod";
import { isColor, isPaintCss, PAINT_CSS_MESSAGE } from "../elements";
import { elementSchema } from "./elements/schema";
import { varsSchema } from "./elements/variables";
import { SAFE_AREAS } from "./safe-areas";

export const TIMELINE_VERSION = 1;

export const CLIP_KINDS = [
  "solid",
  "text",
  "image",
  "video",
  "audio",
  "subtitle",
  "composition",
] as const;
export type ClipKind = (typeof CLIP_KINDS)[number];
/** `CLIP_KIND.video` rather than a bare "video" wherever code compares kinds. */
export const CLIP_KIND: { readonly [K in ClipKind]: K } = {
  solid: "solid",
  text: "text",
  image: "image",
  video: "video",
  audio: "audio",
  subtitle: "subtitle",
  composition: "composition",
};

export const FIT_MODES = ["cover", "contain", "fill"] as const;
export const TRANSITION_KINDS = ["fade", "wipe", "slide", "zoom"] as const;
export const EASINGS = ["linear", "in", "out", "inOut"] as const;
export const TEXT_ALIGNS = ["left", "center", "right"] as const;
export const ANIMATABLE = [
  "x",
  "y",
  "width",
  "height",
  "scale",
  "rotation",
  "opacity",
  "volume",
] as const;
export const AUDIO_ANIMATABLE = ["volume"] as const;

const frames = z.number().int().min(0);
const seconds = z.number().min(0);
const color = z.string().refine(isColor, 'must be a colour like "#1D4ED8"');
export const paintCssSchema = z.string().refine(isPaintCss, PAINT_CSS_MESSAGE);

export const boxSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
});

export const keyframeSchema = z.strictObject({
  frame: frames,
  value: z.number(),
  easing: z.enum(EASINGS).optional(),
});

export const transitionSchema = z.strictObject({
  kind: z.enum(TRANSITION_KINDS),
  duration: frames.min(1),
});

/** Placement on the timeline in frames; `start` is where the clip begins, `duration` how long it shows. */
const clipBase = z.strictObject({
  id: z.string().min(1),
  start: frames,
  duration: frames.min(1),
  label: z.string().optional(),
});

/** Where and how a visual clip is drawn. Keyframe frames are relative to the clip's start. */
const visual = z.strictObject({
  box: boxSchema.optional(),
  opacity: z.number().min(0).max(1).optional(),
  rotation: z.number().optional(),
  scale: z.number().positive().optional(),
  keyframes: z.partialRecord(z.enum(ANIMATABLE), z.array(keyframeSchema).min(1)).optional(),
  transitionIn: transitionSchema.optional(),
  transitionOut: transitionSchema.optional(),
});

/** Media playback: `trimStart` skips into the source; volume 0..2; fades in seconds. */
const playback = z.strictObject({
  trimStart: seconds.optional(),
  playbackRate: z.number().positive().optional(),
  volume: z.number().min(0).max(2).optional(),
  fadeIn: seconds.optional(),
  fadeOut: seconds.optional(),
});

export const textStyleSchema = z.strictObject({
  fontFamily: z.string().optional(),
  fontSize: z.number().positive().optional(),
  fontWeight: z.number().int().min(100).max(900).optional(),
  color: color.optional(),
  align: z.enum(TEXT_ALIGNS).optional(),
  lineHeight: z.number().positive().optional(),
  background: paintCssSchema.optional(),
  padding: z.number().min(0).optional(),
  radius: z.number().min(0).optional(),
});

export const cueSchema = z.strictObject({ start: seconds, end: seconds, text: z.string() });

export const solidClipSchema = clipBase
  .extend(visual.shape)
  .extend({ kind: z.literal("solid"), color: paintCssSchema });
export const textClipSchema = clipBase
  .extend(visual.shape)
  .extend({ kind: z.literal("text"), text: z.string(), style: textStyleSchema.optional() });
export const imageClipSchema = clipBase.extend(visual.shape).extend({
  kind: z.literal("image"),
  asset: z.string().min(1),
  fit: z.enum(FIT_MODES).optional(),
});
export const videoClipSchema = clipBase
  .extend(visual.shape)
  .extend(playback.shape)
  .extend({
    kind: z.literal("video"),
    asset: z.string().min(1),
    fit: z.enum(FIT_MODES).optional(),
    muted: z.boolean().optional(),
  });
export const audioClipSchema = clipBase.extend(playback.shape).extend({
  kind: z.literal("audio"),
  asset: z.string().min(1),
  keyframes: z.partialRecord(z.enum(AUDIO_ANIMATABLE), z.array(keyframeSchema).min(1)).optional(),
});
export const subtitleClipSchema = clipBase.extend(visual.shape).extend({
  kind: z.literal("subtitle"),
  cues: z.array(cueSchema).optional(),
  asset: z.string().min(1).optional(),
  style: textStyleSchema.optional(),
});
/** A template placed in a video: its own copy of the element tree. `template` records where it came from. */
export const compositionClipSchema = clipBase.extend(visual.shape).extend({
  kind: z.literal("composition"),
  template: z.string().min(1).optional(),
  /** Typed values the elements bind to; frames of their keyframes are relative to the clip's start. */
  vars: varsSchema.optional(),
  elements: z.array(elementSchema),
});

export const clipSchema = z.discriminatedUnion("kind", [
  solidClipSchema,
  textClipSchema,
  imageClipSchema,
  videoClipSchema,
  audioClipSchema,
  subtitleClipSchema,
  compositionClipSchema,
]);

/** `locked`: no edit may change the track. `syncLocked` (default on): ripples on other tracks move this track's later clips too. */
export const trackSchema = z.strictObject({
  id: z.string().min(1),
  hidden: z.boolean().optional(),
  locked: z.boolean().optional(),
  syncLocked: z.boolean().optional(),
  clips: z.array(clipSchema),
});

/** `src`: a path relative to the document's asset root, or an http(s) URL. */
export const assetSchema = z.strictObject({ src: z.string().min(1) });

export const timelineSchema = z.strictObject({
  version: z.literal(TIMELINE_VERSION),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  fps: z.number().positive(),
  durationInFrames: frames.min(1),
  background: paintCssSchema.optional(),
  /** Final mix: `loudness` normalises to that integrated LUFS (e.g. -14 for YouTube). */
  audio: z.strictObject({ loudness: z.number().min(-40).max(-5).optional() }).optional(),
  /** Which platform UI to keep text clear of (useLayout().safe); broadcast title safe when absent. */
  safeArea: z.enum(SAFE_AREAS).optional(),
  /** Brand tokens elements link to: primary, secondary, accent, background, surface, foreground, muted, fontHeading, fontBody, radius, motion, locale, direction. */
  theme: z.record(z.string(), z.string()).optional(),
  assets: z.record(z.string(), assetSchema).default({}),
  tracks: z.array(trackSchema),
});

export type Box = z.infer<typeof boxSchema>;
export type Keyframe = z.infer<typeof keyframeSchema>;
export type Transition = z.infer<typeof transitionSchema>;
export type TextStyle = z.infer<typeof textStyleSchema>;
export type Cue = z.infer<typeof cueSchema>;
export type Clip = z.infer<typeof clipSchema>;
export type VisualClip = Exclude<Clip, { kind: "audio" }>;
export type Track = z.infer<typeof trackSchema>;
export type Timeline = z.infer<typeof timelineSchema>;
export type TimelineInput = z.input<typeof timelineSchema>;
export type ClipOf<K extends ClipKind> = Extract<Clip, { kind: K }>;
