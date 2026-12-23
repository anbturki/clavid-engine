import { z } from "zod";
import { inUnit, ofSchema, spanOf, type TimeSourceAdapter, unitSchema } from "./port";

const params = z.strictObject({ time: z.literal("elapsed"), of: ofSchema, unit: unitSchema });

export const elapsed: TimeSourceAdapter<z.infer<typeof params>> = {
  params,
  example: '{ "time": "elapsed", "unit": "seconds" }',
  value: ({ of, unit }, scope) => inUnit(Math.max(0, spanOf(of, scope).frame), unit, scope.fps),
};
