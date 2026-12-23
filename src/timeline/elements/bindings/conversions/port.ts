import type { z } from "zod";
import type { DataType } from "../data-types";

export type ConversionContext = { locale: string };

/**
 * One conversion: its settings, the types it takes and gives, and the maths.
 * `apply` gets whatever the step before gave and returns undefined when it cannot use it.
 */
export type ConversionAdapter<C> = {
  config: z.ZodType<C>;
  example: string;
  accepts: readonly DataType[];
  output: (config: C) => DataType;
  problem?: (config: C) => string | undefined;
  apply: (config: C, input: unknown, context: ConversionContext) => unknown;
};

export const asNumber = (input: unknown) =>
  typeof input === "number" && Number.isFinite(input) ? input : undefined;

export const asText = (input: unknown) => {
  if (typeof input === "string") return input;
  return asNumber(input) === undefined ? undefined : String(input);
};

/** Applies `fn` to a number input; anything else gives undefined. */
export const onNumber =
  <C>(fn: (config: C, n: number, context: ConversionContext) => unknown) =>
  (config: C, input: unknown, context: ConversionContext) => {
    const n = asNumber(input);
    return n === undefined ? undefined : fn(config, n, context);
  };
