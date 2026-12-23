import { z } from "zod";

/** The fixed easing maths. A named easing is data: one of these forms with a name. */
export const EASING_FORMS = ["bezier", "spring", "steps", "curve"] as const;
export type EasingForm = (typeof EASING_FORMS)[number];

/** Where a step changes: `start` jumps as a step begins, `end` holds until it is over (CSS `steps()` jump-start and jump-end). */
export const STEP_POSITIONS = ["start", "end"] as const;
export type StepPosition = (typeof STEP_POSITIONS)[number];
export const STEP_POSITION: { readonly [K in StepPosition]: K } = { start: "start", end: "end" };

const handleX = z.number().min(0).max(1);
const handleY = z.number().min(-10).max(10);

/** `curve` is CSS `linear()` with evenly spread points: output values joined by straight lines. */
export const easingCurveSchema = z.union([
  z.strictObject({ bezier: z.tuple([handleX, handleY, handleX, handleY]) }),
  z.strictObject({
    spring: z.strictObject({
      mass: z.number().positive().max(100),
      stiffness: z.number().positive().max(10000),
      damping: z.number().positive().max(1000),
    }),
  }),
  z.strictObject({
    steps: z.strictObject({ count: z.number().int().min(1).max(1000), at: z.enum(STEP_POSITIONS) }),
  }),
  z.strictObject({ curve: z.array(z.number().min(-10).max(10)).min(2).max(1000) }),
]);
export type EasingCurve = z.infer<typeof easingCurveSchema>;

/** A keyframe's easing: the name of a named easing, or a curve written in place. */
export const easingRefSchema = z.union([z.string().min(1), easingCurveSchema]);
export type EasingRef = z.infer<typeof easingRefSchema>;

/** Named easings by name; the built-in set is data, so callers can add more. */
export type EasingLibrary = Readonly<Record<string, EasingCurve>>;

const SHOWN_NAMES = 12;

export const easingNameProblem = (name: string, library: EasingLibrary): string | undefined => {
  if (Object.hasOwn(library, name)) return undefined;
  const names = Object.keys(library);
  const more = names.length > SHOWN_NAMES ? `, ... (${names.length} in all)` : "";
  return `unknown easing "${name}": use one of ${names.slice(0, SHOWN_NAMES).join(", ")}${more}, or write a curve like { "bezier": [0.2, 0, 0, 1] }`;
};
