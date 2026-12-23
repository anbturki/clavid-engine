import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import { asText, type ConversionAdapter } from "./port";

const config = z.strictObject({
  length: z.number().int().min(1).max(40),
  with: z.string().length(1).default("0"),
});

/** Fills the front up to `length` characters, so 7 shows as 07; a minus sign stays in front. */
export const pad: ConversionAdapter<z.infer<typeof config>> = {
  config,
  example: '{ "pad": { "length": 2 } }',
  accepts: [DATA_TYPE.number, DATA_TYPE.text],
  output: () => DATA_TYPE.text,
  apply: ({ length, with: fill }, input) => {
    const text = asText(input);
    if (text === undefined) return undefined;
    if (typeof input === "number" && input < 0)
      return `-${text.slice(1).padStart(length - 1, fill)}`;
    return text.padStart(length, fill);
  },
};
