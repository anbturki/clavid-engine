import type { DataType } from "../data-types";
import { add } from "./add";
import { clamp } from "./clamp";
import { clock } from "./clock";
import { colorMix } from "./color-mix";
import { dateFormat } from "./date-format";
import { mapRange } from "./map-range";
import { multiply } from "./multiply";
import { numberFormat } from "./number-format";
import { pad } from "./pad";
import { pick } from "./pick";
import type { ConversionAdapter, ConversionContext } from "./port";
import { prefix } from "./prefix";
import { reveal } from "./reveal";
import { round } from "./round";
import { step } from "./step";
import { suffix } from "./suffix";

export type { ConversionAdapter, ConversionContext } from "./port";

/** The fixed conversions a binding chains. Adding one is a new file plus an entry here. */
export const CONVERSION_KINDS = [
  "round",
  "mapRange",
  "clamp",
  "step",
  "multiply",
  "add",
  "numberFormat",
  "dateFormat",
  "prefix",
  "suffix",
  "pad",
  "clock",
  "pick",
  "reveal",
  "colorMix",
] as const;
export type ConversionKind = (typeof CONVERSION_KINDS)[number];

const ADAPTERS = {
  round,
  mapRange,
  clamp,
  step,
  multiply,
  add,
  numberFormat,
  dateFormat,
  prefix,
  suffix,
  pad,
  clock,
  pick,
  reveal,
  colorMix,
} satisfies { readonly [K in ConversionKind]: unknown };

type ConfigOf<A> = A extends ConversionAdapter<infer C> ? C : never;
type ConfigMap = { [K in ConversionKind]: ConfigOf<(typeof ADAPTERS)[K]> };

export const CONVERSIONS: { readonly [K in ConversionKind]: ConversionAdapter<ConfigMap[K]> } =
  ADAPTERS;

/** One checked step of a binding, its settings already bound in. */
export type Conversion = {
  kind: ConversionKind;
  accepts: readonly DataType[];
  output: DataType;
  apply: (input: unknown, context: ConversionContext) => unknown;
};

export const isConversionKind = (value: string): value is ConversionKind =>
  CONVERSION_KINDS.some((k) => k === value);

/** Checks one step's settings; a string says what is wrong. */
export const parseConversion = <K extends ConversionKind>(
  kind: K,
  raw: unknown,
): Conversion | string => {
  const adapter = CONVERSIONS[kind];
  const parsed = adapter.config.safeParse(raw);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    const where = issue?.path.length ? `"${issue.path.join(".")}" ` : "";
    return `${kind}: ${where}${issue?.message ?? "is not right"}. Write it like ${adapter.example}`;
  }
  const config = parsed.data;
  const problem = adapter.problem?.(config);
  if (problem) return `${kind} ${problem}`;
  return {
    kind,
    accepts: adapter.accepts,
    output: adapter.output(config),
    apply: (input, context) => adapter.apply(config, input, context),
  };
};
