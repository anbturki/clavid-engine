import { z } from "zod";
import { ASPECTS, type Aspect, ORIENTATIONS, type Orientation } from "../aspects";

/** The video sizes and orientations an element can change its settings for. */
export const SIZE_KEYS = [...ASPECTS, ...ORIENTATIONS] as const;
export type SizeKey = (typeof SIZE_KEYS)[number];

export const isSizeKey = (value: string): value is SizeKey => SIZE_KEYS.some((k) => k === value);

/** Settings that replace the element's own on one size or orientation; keys are checked by validation so the message can list them. */
export const overridesSchema = z.record(z.string(), z.record(z.string(), z.unknown()));
export type Overrides = z.infer<typeof overridesSchema>;

type Props = Readonly<Record<string, unknown>>;

/** The element's settings on this canvas: its own, then its orientation's, then its aspect's, the more exact one winning. */
export const propsForSize = (
  props: Props,
  overrides: Overrides | undefined,
  canvas: { aspect: Aspect; orientation: Orientation },
): Props => {
  if (!overrides) return props;
  return { ...props, ...overrides[canvas.orientation], ...overrides[canvas.aspect] };
};
