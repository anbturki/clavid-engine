import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import { type ConversionAdapter, onNumber } from "./port";

const config = z.strictObject({
  inMin: z.number(),
  inMax: z.number(),
  outMin: z.number(),
  outMax: z.number(),
  clamp: z.boolean().optional(),
});

/** Maps inMin..inMax onto outMin..outMax on a straight line. */
export const mapRange: ConversionAdapter<z.infer<typeof config>> = {
  config,
  example:
    '{ "mapRange": { "inMin": 0, "inMax": 100, "outMin": 0, "outMax": 360, "clamp": true } }',
  accepts: [DATA_TYPE.number],
  output: () => DATA_TYPE.number,
  problem: ({ inMin, inMax }) =>
    inMin === inMax ? "needs inMin and inMax to be different numbers" : undefined,
  apply: onNumber(({ inMin, inMax, outMin, outMax, clamp }, n) => {
    const t = (n - inMin) / (inMax - inMin);
    const within = clamp ? Math.min(1, Math.max(0, t)) : t;
    return outMin + (outMax - outMin) * within;
  }),
};
