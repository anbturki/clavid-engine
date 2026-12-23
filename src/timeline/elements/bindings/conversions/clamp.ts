import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import { type ConversionAdapter, onNumber } from "./port";

const config = z.strictObject({ min: z.number(), max: z.number() });

export const clamp: ConversionAdapter<z.infer<typeof config>> = {
  config,
  example: '{ "clamp": { "min": 0, "max": 100 } }',
  accepts: [DATA_TYPE.number],
  output: () => DATA_TYPE.number,
  problem: ({ min, max }) => (min > max ? "needs min to be at most max" : undefined),
  apply: onNumber(({ min, max }, n) => Math.min(max, Math.max(min, n))),
};
