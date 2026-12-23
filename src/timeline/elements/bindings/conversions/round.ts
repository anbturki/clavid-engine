import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import { type ConversionAdapter, onNumber } from "./port";

export const ROUND_MODES = ["nearest", "down", "up"] as const;
type RoundMode = (typeof ROUND_MODES)[number];

const ROUNDERS: { readonly [K in RoundMode]: (n: number) => number } = {
  nearest: Math.round,
  down: Math.floor,
  up: Math.ceil,
};

const decimals = z.number().int().min(0).max(10);
const config = z.union([
  decimals,
  z.strictObject({ decimals: decimals.default(0), mode: z.enum(ROUND_MODES).default("nearest") }),
]);

const settingsOf = (value: z.infer<typeof config>) =>
  typeof value === "number" ? { decimals: value, mode: ROUND_MODES[0] } : value;

/** `{ "round": 0 }` to whole numbers, or `{ "round": { "decimals": 0, "mode": "up" } }`. */
export const round: ConversionAdapter<z.infer<typeof config>> = {
  config,
  example: '{ "round": 0 } or { "round": { "decimals": 0, "mode": "up" } }',
  accepts: [DATA_TYPE.number],
  output: () => DATA_TYPE.number,
  apply: onNumber((value, n) => {
    const { decimals, mode } = settingsOf(value);
    const scale = 10 ** decimals;
    return ROUNDERS[mode](n * scale) / scale;
  }),
};
