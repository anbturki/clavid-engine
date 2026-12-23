import { z } from "zod";
import { easingRefSchema } from "./easing";

/** What happens after a property's last keyframe: hold it, start over, or play back and forth. */
export const LOOP_MODES = ["none", "loop", "ping-pong"] as const;
export type LoopMode = (typeof LOOP_MODES)[number];
export const LOOP_MODE: { readonly [K in LoopMode]: K } = {
  none: "none",
  loop: "loop",
  "ping-pong": "ping-pong",
};

/** The parts a text animates one after another. */
export const TEXT_UNITS = ["word", "line", "letter"] as const;
export type TextUnit = (typeof TEXT_UNITS)[number];
export const TEXT_UNIT: { readonly [K in TextUnit]: K } = {
  word: "word",
  line: "line",
  letter: "letter",
};

/** Which unit moves first. */
export const STAGGER_ORDERS = ["start", "end", "center"] as const;
export type StaggerOrder = (typeof STAGGER_ORDERS)[number];
export const STAGGER_ORDER: { readonly [K in StaggerOrder]: K } = {
  start: "start",
  end: "end",
  center: "center",
};

/** A property value taken from the video's theme when it renders. */
export const themeTokenSchema = z.strictObject({ token: z.string().min(1) });
export type ThemeToken = z.infer<typeof themeTokenSchema>;
export const isThemeToken = (value: unknown): value is ThemeToken =>
  themeTokenSchema.safeParse(value).success;

const frames = z.number().int().min(0);

/** `easing` shapes the move from this keyframe to the next, as in CSS keyframes. Values are checked against the catalogue. */
export const elementKeyframeSchema = z.strictObject({
  frame: frames,
  value: z.unknown(),
  easing: easingRefSchema.optional(),
});
export type ElementKeyframe = z.infer<typeof elementKeyframeSchema>;

export const keyframeTracksSchema = z.record(z.string(), z.array(elementKeyframeSchema).min(1));
export type KeyframeTracks = z.infer<typeof keyframeTracksSchema>;

export const loopsSchema = z.record(z.string(), z.enum(LOOP_MODES));
export type Loops = z.infer<typeof loopsSchema>;

/** Per word, line or letter animation of a text: every unit plays the same keyframes, each `stagger` frames after the one before. */
export const textUnitsSchema = z.strictObject({
  by: z.enum(TEXT_UNITS),
  stagger: z.number().min(0).max(10000).default(0),
  order: z.enum(STAGGER_ORDERS).optional(),
  keyframes: keyframeTracksSchema,
  loops: loopsSchema.optional(),
});
export type TextUnits = z.infer<typeof textUnitsSchema>;

/** What a unit's span can show without changing the text's layout: CSS that applies to inline boxes, or needs an inline-block. */
export const UNIT_TARGETS = [
  "left",
  "top",
  "rotate",
  "scale",
  "transform-origin",
  "opacity",
  "color",
  "filter.blur",
  "filter.brightness",
  "filter.contrast",
  "filter.saturate",
  "filter.hue-rotate",
  "filter.grayscale",
  "filter.sepia",
  "filter.invert",
  "filter.drop-shadow",
] as const;
export type UnitTarget = (typeof UNIT_TARGETS)[number];

/** Transforms do not apply to inline boxes, so a unit that turns or scales becomes an inline-block. */
export const INLINE_BLOCK_TARGETS: readonly UnitTarget[] = ["rotate", "scale", "transform-origin"];

export const unitStaggerIndex = (index: number, count: number, order: StaggerOrder | undefined) => {
  switch (order ?? STAGGER_ORDER.start) {
    case STAGGER_ORDER.start:
      return index;
    case STAGGER_ORDER.end:
      return count - 1 - index;
    case STAGGER_ORDER.center:
      return Math.abs(index - (count - 1) / 2);
  }
};
