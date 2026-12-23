import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import { type ConversionAdapter, onNumber } from "./port";

export const add: ConversionAdapter<number> = {
  config: z.number(),
  example: '{ "add": 1 }',
  accepts: [DATA_TYPE.number],
  output: () => DATA_TYPE.number,
  apply: onNumber((amount, n) => n + amount),
};
