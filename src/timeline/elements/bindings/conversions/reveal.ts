import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import { type ConversionAdapter, onNumber } from "./port";

const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The first letters of a text, as many as the number says: a typed count becomes typed text. */
export const reveal: ConversionAdapter<string> = {
  config: z.string().max(20000),
  example: '{ "reveal": "Hello world" }',
  accepts: [DATA_TYPE.number],
  output: () => DATA_TYPE.text,
  apply: onNumber((text, n) =>
    Array.from(letters.segment(text), (s) => s.segment)
      .slice(0, Math.max(0, Math.floor(n)))
      .join(""),
  ),
};
