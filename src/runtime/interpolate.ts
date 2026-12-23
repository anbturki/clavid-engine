/**
 * `interpolate` and `Easing` with Remotion's documented contract (remotion.dev/docs/interpolate, /docs/easing).
 * Easing formulas follow React Native's Easing.js and bezier.js (MIT, Meta Platforms), which Remotion documents as the same API.
 */
import { springEasing } from "./spring";

export const EXTRAPOLATIONS = ["extend", "clamp", "identity", "wrap"] as const;
export type Extrapolation = (typeof EXTRAPOLATIONS)[number];
const [EXTEND, CLAMP, IDENTITY, WRAP] = EXTRAPOLATIONS;

export const INTERPOLATE_OUTPUTS = ["linear", "perceptual-scale"] as const;
export type InterpolateOutput = (typeof INTERPOLATE_OUTPUTS)[number];
const PERCEPTUAL = INTERPOLATE_OUTPUTS[1];

export type EasingFn = (t: number) => number;

export type InterpolateOptions = {
  easing?: EasingFn | readonly EasingFn[];
  extrapolateLeft?: Extrapolation;
  extrapolateRight?: Extrapolation;
  posterize?: number;
  output?: InterpolateOutput;
};

const linear: EasingFn = (t) => t;

export const assertValidInterpolateEasingOption = (
  easing: InterpolateOptions["easing"],
  inputRangeLength: number,
) => {
  if (Array.isArray(easing) && easing.length !== Math.max(0, inputRangeLength - 1)) {
    throw new Error(
      `interpolate: an easing array needs inputRange.length - 1 (${inputRangeLength - 1}) entries, got ${easing.length}`,
    );
  }
};

export const assertValidInterpolatePosterizeOption = (posterize: number | undefined) => {
  if (posterize !== undefined && !(posterize > 0 && Number.isFinite(posterize)))
    throw new Error(`interpolate: posterize must be a positive finite number, got ${posterize}`);
};

const assertRanges = (inputRange: readonly number[], outputLength: number) => {
  if (inputRange.length !== outputLength || inputRange.length < 1)
    throw new Error("interpolate: inputRange and outputRange need the same length, at least 1");
  for (let i = 1; i < inputRange.length; i++) {
    if (!(inputRange[i] > inputRange[i - 1]))
      throw new Error(
        `interpolate: inputRange must be strictly increasing, got [${inputRange.join(", ")}]`,
      );
  }
};

const wrapInto = (input: number, min: number, max: number) =>
  min + ((((input - min) % (max - min)) + (max - min)) % (max - min));
const toArea = (v: number) => Math.sign(v) * v * v;
const fromArea = (a: number) => Math.sign(a) * Math.sqrt(Math.abs(a));

const easingFor = (easing: InterpolateOptions["easing"], segment: number): EasingFn => {
  if (easing === undefined) return linear;
  if (typeof easing === "function") return easing;
  return easing[segment] ?? linear;
};

type Placement = { segment: number; progress: number } | { passthrough: number };

/** Where `input` falls: a segment and its 0..1 progress (past the ends when extending), or a value returned as is. */
const place = (
  input: number,
  inputRange: readonly number[],
  options: InterpolateOptions,
  outputs: { first: number; last: number },
): Placement | { value: number } => {
  const first = inputRange[0];
  const last = inputRange[inputRange.length - 1];
  const left = options.extrapolateLeft ?? EXTEND;
  const right = options.extrapolateRight ?? EXTEND;
  let x = input;
  if (x < first && left === WRAP) x = wrapInto(x, first, last);
  if (x > last && right === WRAP) x = wrapInto(x, first, last);
  if (x < first && left === CLAMP) return { value: outputs.first };
  if (x > last && right === CLAMP) return { value: outputs.last };
  if ((x < first && left === IDENTITY) || (x > last && right === IDENTITY))
    return { passthrough: x };
  let segment = 1;
  while (segment < inputRange.length - 1 && x > inputRange[segment]) segment++;
  const lo = inputRange[segment - 1];
  const hi = inputRange[segment];
  return { segment: segment - 1, progress: (x - lo) / (hi - lo) };
};

const interpolateNumber = (
  input: number,
  inputRange: readonly number[],
  outputRange: readonly number[],
  options: InterpolateOptions,
): number => {
  if (inputRange.length === 1) return outputRange[0];
  const placed = place(input, inputRange, options, {
    first: outputRange[0],
    last: outputRange[outputRange.length - 1],
  });
  if ("value" in placed) return placed.value;
  if ("passthrough" in placed) return placed.passthrough;
  const eased = easingFor(options.easing, placed.segment)(placed.progress);
  const from = outputRange[placed.segment];
  const to = outputRange[placed.segment + 1];
  if (options.output !== PERCEPTUAL) return from + (to - from) * eased;
  return fromArea(toArea(from) + (toArea(to) - toArea(from)) * eased);
};

/** Maps `input` through the ranges; outputs are numbers or equal-length number tuples (one interpolation per component). */
export function interpolate(
  input: number,
  inputRange: readonly number[],
  outputRange: readonly number[],
  options?: InterpolateOptions,
): number;
export function interpolate(
  input: number,
  inputRange: readonly number[],
  outputRange: readonly (readonly number[])[],
  options?: InterpolateOptions,
): number[];
export function interpolate(
  input: number,
  inputRange: readonly number[],
  outputRange: readonly number[] | readonly (readonly number[])[],
  options: InterpolateOptions = {},
): number | number[] {
  assertRanges(inputRange, outputRange.length);
  assertValidInterpolateEasingOption(options.easing, inputRange.length);
  assertValidInterpolatePosterizeOption(options.posterize);
  const x =
    options.posterize === undefined
      ? input
      : Math.floor(input / options.posterize) * options.posterize;
  const [head] = outputRange;
  if (typeof head === "number")
    return interpolateNumber(x, inputRange, outputRange as readonly number[], options);
  const tuples = outputRange as readonly (readonly number[])[];
  const size = tuples[0].length;
  if (tuples.some((t) => t.length !== size))
    throw new Error("interpolate: every tuple in outputRange needs the same length");
  return Array.from({ length: size }, (_, i) =>
    interpolateNumber(
      x,
      inputRange,
      tuples.map((t) => t[i]),
      options,
    ),
  );
}

const NEWTON_ITERATIONS = 4;
const NEWTON_MIN_SLOPE = 0.001;
const SUBDIVISION_PRECISION = 1e-7;
const SUBDIVISION_MAX_ITERATIONS = 10;

/** CSS cubic-bezier(x1, y1, x2, y2): solve x(t) = x for t, return y(t). */
const bezier = (x1: number, y1: number, x2: number, y2: number): EasingFn => {
  if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1)
    throw new Error("Easing.bezier: x values must be in the [0, 1] range");
  if (x1 === y1 && x2 === y2) return linear;
  const coord = (t: number, p1: number, p2: number) =>
    3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3;
  const slope = (t: number, p1: number, p2: number) =>
    3 * (1 - t) ** 2 * p1 + 6 * (1 - t) * t * (p2 - p1) + 3 * t ** 2 * (1 - p2);
  const bisect = (x: number) => {
    let [lo, hi, t] = [0, 1, x];
    for (let i = 0; i < SUBDIVISION_MAX_ITERATIONS * 3; i++) {
      const error = coord(t, x1, x2) - x;
      if (Math.abs(error) < SUBDIVISION_PRECISION) break;
      if (error > 0) hi = t;
      else lo = t;
      t = (lo + hi) / 2;
    }
    return t;
  };
  const solve = (x: number) => {
    let t = x;
    for (let i = 0; i < NEWTON_ITERATIONS; i++) {
      const d = slope(t, x1, x2);
      if (d < NEWTON_MIN_SLOPE) return bisect(x);
      t -= (coord(t, x1, x2) - x) / d;
    }
    return Math.abs(coord(t, x1, x2) - x) < SUBDIVISION_PRECISION ? t : bisect(x);
  };
  return (x) => (x <= 0 || x >= 1 ? x : coord(solve(x), y1, y2));
};

const easeCurve = bezier(0.42, 0, 1, 1);

const bounce: EasingFn = (t) => {
  if (t < 1 / 2.75) return 7.5625 * t * t;
  if (t < 2 / 2.75) return 7.5625 * (t - 1.5 / 2.75) ** 2 + 0.75;
  if (t < 2.5 / 2.75) return 7.5625 * (t - 2.25 / 2.75) ** 2 + 0.9375;
  return 7.5625 * (t - 2.625 / 2.75) ** 2 + 0.984375;
};

export const Easing = {
  step0: (n: number) => (n > 0 ? 1 : 0),
  step1: (n: number) => (n >= 1 ? 1 : 0),
  linear,
  ease: (t: number) => easeCurve(t),
  quad: (t: number) => t * t,
  cubic: (t: number) => t * t * t,
  poly:
    (n: number): EasingFn =>
    (t) =>
      t ** n,
  sin: (t: number) => 1 - Math.cos((t * Math.PI) / 2),
  circle: (t: number) => 1 - Math.sqrt(1 - t * t),
  exp: (t: number) => 2 ** (10 * (t - 1)),
  elastic:
    (bounciness = 1): EasingFn =>
    (t) =>
      1 - Math.cos((t * Math.PI) / 2) ** 3 * Math.cos(t * bounciness * Math.PI),
  back:
    (s = 1.70158): EasingFn =>
    (t) =>
      t * t * ((s + 1) * t - s),
  bounce,
  bezier,
  spring: springEasing,
  in: (easing: EasingFn): EasingFn => easing,
  out:
    (easing: EasingFn): EasingFn =>
    (t) =>
      1 - easing(1 - t),
  inOut:
    (easing: EasingFn): EasingFn =>
    (t) =>
      t < 0.5 ? easing(t * 2) / 2 : 1 - easing((1 - t) * 2) / 2,
};
