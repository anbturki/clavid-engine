import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import { asText, type ConversionAdapter } from "./port";

export const prefix: ConversionAdapter<string> = {
  config: z.string().max(200),
  example: '{ "prefix": "$" }',
  accepts: [DATA_TYPE.number, DATA_TYPE.text, DATA_TYPE.color],
  output: () => DATA_TYPE.text,
  apply: (before, input) => {
    const text = asText(input);
    return text === undefined ? undefined : `${before}${text}`;
  },
};
