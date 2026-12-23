import { z } from "zod";
import { ofSchema, spanOf, type TimeSourceAdapter } from "./port";

const params = z.strictObject({ time: z.literal("progress"), of: ofSchema });

/** 0 on the first frame, 1 on the last. */
export const progress: TimeSourceAdapter<z.infer<typeof params>> = {
  params,
  example: '{ "time": "progress", "of": "element" }',
  value: ({ of }, scope) => {
    const { frame, duration } = spanOf(of, scope);
    return Math.min(1, Math.max(0, frame / Math.max(1, duration - 1)));
  },
};
