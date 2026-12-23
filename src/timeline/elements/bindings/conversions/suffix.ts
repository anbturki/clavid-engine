import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import { asText, type ConversionAdapter } from "./port";

export const suffix: ConversionAdapter<string> = {
  config: z.string().max(200),
  example: '{ "suffix": "%" }',
  accepts: [DATA_TYPE.number, DATA_TYPE.text, DATA_TYPE.color],
  output: () => DATA_TYPE.text,
  apply: (after, input) => {
    const text = asText(input);
    return text === undefined ? undefined : `${text}${after}`;
  },
};
