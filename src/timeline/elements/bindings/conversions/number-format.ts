import { z } from "zod";
import { DATA_TYPE } from "../data-types";
import { type ConversionAdapter, onNumber } from "./port";

const config = z.strictObject({
  decimals: z.number().int().min(0).max(10).optional(),
  compact: z.boolean().optional(),
  percent: z.boolean().optional(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/, "must be a three letter currency code like USD")
    .optional(),
  grouping: z.boolean().optional(),
});
type Config = z.infer<typeof config>;

const styleOf = ({ percent, currency }: Config) => {
  if (currency) return "currency";
  return percent ? "percent" : "decimal";
};

const formatters = new Map<string, Intl.NumberFormat>();

const FALLBACK_LOCALE = "en";

const supported = (locale: string) =>
  Intl.NumberFormat.supportedLocalesOf(locale).length > 0 ? locale : FALLBACK_LOCALE;

const formatter = (config: Config, locale: string) => {
  const key = `${locale}|${JSON.stringify(config)}`;
  const known = formatters.get(key);
  if (known) return known;
  const made = new Intl.NumberFormat(supported(locale), {
    style: styleOf(config),
    currency: config.currency,
    notation: config.compact ? "compact" : "standard",
    useGrouping: config.grouping ?? true,
    minimumFractionDigits: config.decimals,
    maximumFractionDigits: config.decimals,
  });
  formatters.set(key, made);
  return made;
};

/** Digits, separators and signs as the theme's locale writes them; `percent` reads 0.75 as 75%. */
export const numberFormat: ConversionAdapter<Config> = {
  config,
  example: '{ "numberFormat": { "decimals": 0, "compact": true } }',
  accepts: [DATA_TYPE.number],
  output: () => DATA_TYPE.text,
  apply: onNumber((settings, n, { locale }) => formatter(settings, locale).format(n)),
};
