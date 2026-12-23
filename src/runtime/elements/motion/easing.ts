import {
  type EasingCurve,
  type EasingForm,
  type EasingLibrary,
  type EasingRef,
  STEP_POSITION,
} from "../../../timeline";
import { Easing, type EasingFn } from "../../interpolate";
import { springEasing } from "../../spring";

type Of<K extends EasingForm> = Extract<EasingCurve, Record<K, unknown>>;
type EasingMaths = { readonly [K in EasingForm]: (curve: Of<K>) => EasingFn };

const linear: EasingFn = (t) => t;

/** CSS `steps()`: the step is floor(t x count), one more for jump-start (drafts.csswg.org/css-easing-2/#step-easing-functions). */
const steps = ({ steps: { count, at } }: Of<"steps">): EasingFn => {
  const jump = at === STEP_POSITION.start ? 1 : 0;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return Math.min(count, Math.floor(t * count) + jump) / count;
  };
};

/** CSS `linear()` with evenly spread points (drafts.csswg.org/css-easing-2/#the-linear-easing-function). */
const curve = ({ curve: points }: Of<"curve">): EasingFn => {
  const last = points.length - 1;
  return (t) => {
    const x = Math.min(Math.max(t, 0), 1) * last;
    const i = Math.min(Math.floor(x), last - 1);
    const from = points[i] ?? 0;
    const to = points[i + 1] ?? from;
    return from + (to - from) * (x - i);
  };
};

/** A spring stretched to settle at the next keyframe; it lands exactly on it. */
const spring = ({ spring: config }: Of<"spring">): EasingFn => {
  const fn = springEasing(config);
  return (t) => (t >= 1 ? 1 : fn(t));
};

const EASING_MATHS: EasingMaths = {
  bezier: ({ bezier: [x1, y1, x2, y2] }) => Easing.bezier(x1, y1, x2, y2),
  spring,
  steps,
  curve,
};

const build = (value: EasingCurve): EasingFn => {
  if ("bezier" in value) return EASING_MATHS.bezier(value);
  if ("spring" in value) return EASING_MATHS.spring(value);
  if ("steps" in value) return EASING_MATHS.steps(value);
  return EASING_MATHS.curve(value);
};

const cache = new WeakMap<object, EasingFn>();

const fromCurve = (value: EasingCurve): EasingFn => {
  const cached = cache.get(value);
  if (cached) return cached;
  const fn = build(value);
  cache.set(value, fn);
  return fn;
};

/** The function for a keyframe's easing; no easing, or a name the library lacks, moves in a straight line. */
export const easingFn = (ref: EasingRef | undefined, library: EasingLibrary): EasingFn => {
  if (ref === undefined) return linear;
  if (typeof ref !== "string") return fromCurve(ref);
  const named = Object.hasOwn(library, ref) ? library[ref] : undefined;
  return named ? fromCurve(named) : linear;
};
