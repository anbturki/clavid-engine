import { z } from "zod";
import { DATA_TYPE, dataTypeOf } from "../data-types";
import { type ConversionAdapter, onNumber } from "./port";

const config = z
  .array(z.union([z.number(), z.string().max(2000)]))
  .min(1)
  .max(1000);

/** The item at a number's place (0 is the first); below or past the ends it holds the first or last item. */
export const pick: ConversionAdapter<z.infer<typeof config>> = {
  config,
  example: '{ "pick": ["Mon", "Tue", "Wed"] }',
  accepts: [DATA_TYPE.number],
  output: (items) => dataTypeOf(items) ?? DATA_TYPE.text,
  problem: (items) =>
    dataTypeOf(items) === undefined ? "needs all numbers or all texts, not a mix" : undefined,
  apply: onNumber((items, n) => items[Math.min(items.length - 1, Math.max(0, Math.floor(n)))]),
};
