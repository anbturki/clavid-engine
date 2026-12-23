import { z } from "zod";
import { keyframeTracksSchema, loopsSchema, textUnitsSchema } from "./motion";
import { overridesSchema } from "./overrides";
import { GEOMETRIES, PRIMITIVES } from "./primitives";

const frames = z.number().int().min(0);

const primitiveSchema = z.enum(PRIMITIVES, {
  error: (issue) =>
    `unknown element type ${JSON.stringify(issue.input)}: use one of ${PRIMITIVES.join(", ")}`,
});
const geometrySchema = z.enum(GEOMETRIES, {
  error: (issue) =>
    `unknown shape outline ${JSON.stringify(issue.input)}: use one of ${GEOMETRIES.join(", ")}`,
});

/** Values are checked against the property catalogue by validateTimeline, not here, so the catalogue can grow as data. */
const propsSchema = z.record(z.string(), z.unknown());

/** One visible piece of a composition. `start` and `duration` are frames relative to the parent; without them it spans the parent. */
export const elementSchema = z.strictObject({
  id: z.string().min(1),
  primitive: primitiveSchema,
  name: z.string().min(1),
  geometry: geometrySchema.optional(),
  start: frames.optional(),
  duration: frames.min(1).optional(),
  props: propsSchema.default({}),
  /** Frames relative to the element's start; any animatable setting of the catalogue. */
  keyframes: keyframeTracksSchema.optional(),
  loops: loopsSchema.optional(),
  units: textUnitsSchema.optional(),
  /** Settings for one video size ("9:16") or orientation ("portrait"), over `props`. */
  overrides: overridesSchema.optional(),
  get children() {
    return z.array(elementSchema).optional();
  },
});

/** Props hold plain values, theme tokens or bindings; the renderer reads each one through the catalogue's type. */
export type Element = z.infer<typeof elementSchema>;
export type ElementInput = z.input<typeof elementSchema>;
