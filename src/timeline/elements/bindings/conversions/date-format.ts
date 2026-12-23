import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import type { ConversionAdapter } from "./port";

const DATE_STYLES = ["short", "medium", "long", "full"] as const;
const TIME_STYLES = ["short", "medium"] as const;

const config = z.strictObject({
  date: z.enum(DATE_STYLES).optional(),
  time: z.enum(TIME_STYLES).optional(),
});
type Config = z.infer<typeof config>;

const dateOf = (input: unknown) => {
  if (typeof input !== "number" && typeof input !== "string") return undefined;
  const date = new Date(input);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

/** A date (ISO text like "2026-10-01", or milliseconds since 1970) in the theme's locale, read in UTC so every render agrees. */
export const dateFormat: ConversionAdapter<Config> = {
  config,
  example: '{ "dateFormat": { "date": "long" } }',
  accepts: [DATA_TYPE.text, DATA_TYPE.number],
  output: () => DATA_TYPE.text,
  apply: ({ date, time }, input, { locale }) => {
    const when = dateOf(input);
    if (!when) return undefined;
    const dateStyle = date ?? (time ? undefined : DATE_STYLES[1]);
    return new Intl.DateTimeFormat(locale, { dateStyle, timeStyle: time, timeZone: "UTC" }).format(
      when,
    );
  },
};
