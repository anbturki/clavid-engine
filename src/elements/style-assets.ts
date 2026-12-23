import { z } from "zod";
import { STYLE_ASSET_KINDS, type StyleAssetKind } from "../constants";
import { easingCurveSchema, easingRefSchema } from "./easing";
import { loopsSchema, STAGGER_ORDERS, TEXT_UNITS } from "./motion";
import { pointSchema, textLayerSchema } from "./values";

export const STYLE_ASSET_KIND: { readonly [K in StyleAssetKind]: K } = {
  animation_preset: "animation_preset",
  text_effect: "text_effect",
  easing: "easing",
  theme: "theme",
  icon: "icon",
  font: "font",
};

/** What a preset animates: the element itself, each of its children in turn, or each word, line or letter of a text. */
export const PRESET_UNITS = ["element", "children", ...TEXT_UNITS] as const;
export type PresetUnit = (typeof PRESET_UNITS)[number];
export const PRESET_UNIT: { readonly [K in PresetUnit]: K } = {
  element: "element",
  children: "children",
  word: "word",
  line: "line",
  letter: "letter",
};

/** Where a preset sits when no start is given: from the element's start, ending at its end, or from its start to repeat. */
export const PRESET_PHASES = ["in", "out", "loop"] as const;
export type PresetPhase = (typeof PRESET_PHASES)[number];
export const PRESET_PHASE: { readonly [K in PresetPhase]: K } = {
  in: "in",
  out: "out",
  loop: "loop",
};

/** A value relative to the element's own value when the preset is applied; `{ "offset": 0 }` is the element's own value. */
export const offsetValueSchema = z.strictObject({ offset: z.union([z.number(), pointSchema]) });
export type OffsetValue = z.infer<typeof offsetValueSchema>;
export const isOffsetValue = (value: unknown): value is OffsetValue =>
  offsetValueSchema.safeParse(value).success;

export const presetKeyframeSchema = z.strictObject({
  at: z.number().min(0).max(1),
  value: z.unknown(),
  easing: easingRefSchema.optional(),
});

const frames = z.number().int().min(1).max(100000);

export const animationPresetSchema = z.strictObject({
  unit: z.enum(PRESET_UNITS),
  phase: z.enum(PRESET_PHASES).default(PRESET_PHASE.in),
  duration: frames,
  stagger: z.number().min(0).max(10000).optional(),
  order: z.enum(STAGGER_ORDERS).optional(),
  keyframes: z.record(z.string(), z.array(presetKeyframeSchema).min(1)),
  loops: loopsSchema.optional(),
});

export const textEffectSchema = z.strictObject({
  layers: z.array(textLayerSchema),
  props: z.record(z.string(), z.unknown()).optional(),
});

/** Colour, font, radius and motion tokens, written like the timeline's own `theme`. */
export const themeAssetSchema = z.strictObject({ tokens: z.record(z.string(), z.string()) });

/** SVG path data drawn in a `width` by `height` box. */
export const iconAssetSchema = z.strictObject({
  path: z.string().min(1).max(100000),
  width: z.number().positive(),
  height: z.number().positive(),
});

/** A Google Fonts family name. */
export const fontAssetSchema = z.strictObject({
  family: z.string().min(1).max(200),
  weights: z.array(z.number().int().min(1).max(1000)).optional(),
});

const base = {
  id: z.string().min(1),
  name: z.string().min(1),
  createdBy: z.string().optional(),
  version: z.number().int().min(1).optional(),
};

/** Any reusable style data. Applying one copies its data into an element; nothing links back. */
export const styleAssetSchema = z.discriminatedUnion(
  "kind",
  [
    z.strictObject({ ...base, kind: z.literal("animation_preset"), data: animationPresetSchema }),
    z.strictObject({ ...base, kind: z.literal("text_effect"), data: textEffectSchema }),
    z.strictObject({ ...base, kind: z.literal("easing"), data: easingCurveSchema }),
    z.strictObject({ ...base, kind: z.literal("theme"), data: themeAssetSchema }),
    z.strictObject({ ...base, kind: z.literal("icon"), data: iconAssetSchema }),
    z.strictObject({ ...base, kind: z.literal("font"), data: fontAssetSchema }),
  ],
  {
    error: (issue) =>
      `unknown style asset kind ${JSON.stringify(issue.input)}: use one of ${STYLE_ASSET_KINDS.join(", ")}`,
  },
);

export type StyleAsset = z.infer<typeof styleAssetSchema>;
export type StyleAssetInput = z.input<typeof styleAssetSchema>;
export type StyleAssetOf<K extends StyleAssetKind> = Extract<StyleAsset, { kind: K }>;
export type AnimationPresetData = z.input<typeof animationPresetSchema>;
export type AnimationPreset = z.infer<typeof animationPresetSchema>;
export type TextEffectData = z.infer<typeof textEffectSchema>;
