import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import { type ConversionAdapter, onNumber } from "./port";

const CLOCK_FORMATS = ["m:ss", "mm:ss", "h:mm:ss"] as const;
type ClockFormat = (typeof CLOCK_FORMATS)[number];

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

const two = (n: number) => String(n).padStart(2, "0");

const FORMATS: { readonly [K in ClockFormat]: (seconds: number) => string } = {
  "m:ss": (s) => `${Math.floor(s / SECONDS_PER_MINUTE)}:${two(s % SECONDS_PER_MINUTE)}`,
  "mm:ss": (s) => `${two(Math.floor(s / SECONDS_PER_MINUTE))}:${two(s % SECONDS_PER_MINUTE)}`,
  "h:mm:ss": (s) =>
    `${Math.floor(s / SECONDS_PER_HOUR)}:${two(Math.floor((s % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE))}:${two(s % SECONDS_PER_MINUTE)}`,
};

/** Seconds as a clock; parts of a second are dropped, so round up first for a countdown. */
export const clock: ConversionAdapter<ClockFormat> = {
  config: z.enum(CLOCK_FORMATS),
  example: '{ "clock": "m:ss" }',
  accepts: [DATA_TYPE.number],
  output: () => DATA_TYPE.text,
  apply: onNumber((format, n) => FORMATS[format](Math.max(0, Math.floor(n)))),
};
