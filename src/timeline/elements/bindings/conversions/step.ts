import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import { type ConversionAdapter, onNumber } from "./port";

const config = z.number().positive();

/** Down to a whole number of steps: `{ "step": 5 }` turns 37 into 35. */
export const step: ConversionAdapter<number> = {
  config,
  example: '{ "step": 5 }',
  accepts: [DATA_TYPE.number],
  output: () => DATA_TYPE.number,
  apply: onNumber((size, n) => Math.floor(n / size) * size),
};
