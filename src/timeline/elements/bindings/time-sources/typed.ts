import { z } from "zod";
import { ofSchema, spanOf, type TimeSourceAdapter } from "./port";

const params = z.strictObject({
  time: z.literal("typed"),
  of: ofSchema,
  rate: z.number().positive().max(1000),
});

/** How many letters are typed so far at `rate` letters per second. */
export const typed: TimeSourceAdapter<z.infer<typeof params>> = {
  params,
  example: '{ "time": "typed", "rate": 12 }',
  value: ({ of, rate }, scope) =>
    Math.floor((Math.max(0, spanOf(of, scope).frame) / scope.fps) * rate),
};
