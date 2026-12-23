import { z } from "zod";
import { ofSchema, periodSchema, spanOf, type TimeSourceAdapter } from "./port";

const params = z.strictObject({
  time: z.literal("cycle"),
  of: ofSchema,
  period: periodSchema,
  count: z.number().int().min(1).max(100_000),
});

/** 0, 1, ... count - 1, then 0 again, moving on every `period` frames. */
export const cycle: TimeSourceAdapter<z.infer<typeof params>> = {
  params,
  example: '{ "time": "cycle", "period": 30, "count": 4 }',
  value: ({ of, period, count }, scope) => {
    const step = Math.floor(Math.max(0, spanOf(of, scope).frame) / period);
    return step % count;
  },
};
