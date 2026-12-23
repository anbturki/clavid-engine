import { z } from "zod";
import { inUnit, ofSchema, spanOf, type TimeSourceAdapter, unitSchema } from "./port";

const params = z.strictObject({ time: z.literal("remaining"), of: ofSchema, unit: unitSchema });

/** Time left until the span ends: the full length on the first frame, one frame on the last. */
export const remaining: TimeSourceAdapter<z.infer<typeof params>> = {
  params,
  example: '{ "time": "remaining", "unit": "seconds" }',
  value: ({ of, unit }, scope) => {
    const { frame, duration } = spanOf(of, scope);
    return inUnit(Math.max(0, duration - frame), unit, scope.fps);
  },
};
