import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import { type ConversionAdapter, onNumber } from "./port";

export const multiply: ConversionAdapter<number> = {
  config: z.number(),
  example: '{ "multiply": 2 }',
  accepts: [DATA_TYPE.number],
  output: () => DATA_TYPE.number,
  apply: onNumber((by, n) => n * by),
};
