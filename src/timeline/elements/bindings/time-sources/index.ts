import { cycle } from "./cycle";
import { elapsed } from "./elapsed";
import { oscillator } from "./oscillator";
import type { TimeScope, TimeSourceAdapter } from "./port";
import { progress } from "./progress";
import { remaining } from "./remaining";
import { typed } from "./typed";

export { WAVE_SHAPES, type WaveShape } from "./oscillator";
export * from "./port";

/** The fixed clocks a binding can read. Adding one is a new file plus an entry here. */
export const TIME_SOURCE_KINDS = [
  "progress",
  "elapsed",
  "remaining",
  "typed",
  "cycle",
  "oscillator",
] as const;
export type TimeSourceKind = (typeof TIME_SOURCE_KINDS)[number];

const ADAPTERS = { progress, elapsed, remaining, typed, cycle, oscillator } satisfies {
  readonly [K in TimeSourceKind]: unknown;
};

type ParamsOf<A> = A extends TimeSourceAdapter<infer P> ? P : never;
type ParamsMap = { [K in TimeSourceKind]: ParamsOf<(typeof ADAPTERS)[K]> };

export const TIME_SOURCES: { readonly [K in TimeSourceKind]: TimeSourceAdapter<ParamsMap[K]> } =
  ADAPTERS;

/** A checked time source, its settings already bound in. */
export type TimeSource = { kind: TimeSourceKind; value: (scope: TimeScope) => number };

export const isTimeSourceKind = (value: unknown): value is TimeSourceKind =>
  TIME_SOURCE_KINDS.some((k) => k === value);

export const parseTimeSource = <K extends TimeSourceKind>(
  kind: K,
  raw: unknown,
): TimeSource | string => {
  const adapter = TIME_SOURCES[kind];
  const parsed = adapter.params.safeParse(raw);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    const where = issue?.path.length ? `"${issue.path.join(".")}" ` : "";
    return `time source ${kind}: ${where}${issue?.message ?? "is not right"}. Write it like ${adapter.example}`;
  }
  const params = parsed.data;
  return { kind, value: (scope) => adapter.value(params, scope) };
};
