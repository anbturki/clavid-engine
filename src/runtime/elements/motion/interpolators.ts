import {
  type Gradient,
  type Interpolation,
  isColor,
  isGradient,
  isPoint,
  type Point,
  parseColor,
  type Rgba,
  shadowSchema,
  textLayerSchema,
} from "../../../elements";

type Blend = (from: unknown, to: unknown, t: number) => unknown;

const step: Blend = (from, to, t) => (t < 1 ? from : to);

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const clampChannel = (v: number, max: number) => Math.min(max, Math.max(0, v));

const formatRgba = ([r, g, b, a]: Rgba) =>
  `rgba(${Math.round(clampChannel(r, 255))}, ${Math.round(clampChannel(g, 255))}, ${Math.round(clampChannel(b, 255))}, ${clampChannel(Number(a.toFixed(4)), 1)})`;

const mixColor = (from: string, to: string, t: number) => {
  const a = parseColor(from);
  const b = parseColor(to);
  return formatRgba([
    mix(a[0], b[0], t),
    mix(a[1], b[1], t),
    mix(a[2], b[2], t),
    mix(a[3], b[3], t),
  ]);
};

const mixPoint = (a: Point, b: Point, t: number): Point => ({
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t),
});

const sameShape = (a: Gradient, b: Gradient) =>
  a.gradient === b.gradient && a.stops.length === b.stops.length;

const DEFAULT_ANGLE = 180;

const mixAngle = (a: Gradient, b: Gradient, t: number) => {
  if (a.angle === undefined && b.angle === undefined) return undefined;
  return mix(a.angle ?? DEFAULT_ANGLE, b.angle ?? DEFAULT_ANGLE, t);
};

const mixGradient = (a: Gradient, b: Gradient, t: number): Gradient => ({
  gradient: a.gradient,
  angle: mixAngle(a, b, t),
  stops: a.stops.map((stop, i) => {
    const other = b.stops[i] ?? stop;
    return { color: mixColor(stop.color, other.color, t), at: mix(stop.at, other.at, t) };
  }),
});

/** Colours blend per sRGB channel like interpolateColors; two gradients of the same kind and stop count blend stop by stop. */
const color: Blend = (from, to, t) => {
  if (isColor(from) && isColor(to)) return mixColor(from, to, t);
  if (isGradient(from) && isGradient(to) && sameShape(from, to)) return mixGradient(from, to, t);
  return step(from, to, t);
};

const number: Blend = (from, to, t) =>
  typeof from === "number" && typeof to === "number" ? mix(from, to, t) : step(from, to, t);

const point: Blend = (from, to, t) =>
  isPoint(from) && isPoint(to) ? mixPoint(from, to, t) : step(from, to, t);

type Fields = Record<string, unknown>;

const mixNumbers = (a: Fields, b: Fields, t: number): Fields => {
  const out: Record<string, unknown> = { ...a };
  for (const [key, value] of Object.entries(a)) {
    const other = b[key];
    if (typeof value === "number" && typeof other === "number") out[key] = mix(value, other, t);
    if (key === "color" && typeof value === "string" && typeof other === "string")
      out[key] = mixColor(value, other, t);
  }
  return out;
};

const item = (from: unknown, to: unknown, t: number): unknown => {
  if (typeof from === "number" && typeof to === "number") return mix(from, to, t);
  if (isPoint(from) && isPoint(to)) return mixPoint(from, to, t);
  const shadows = [shadowSchema.safeParse(from), shadowSchema.safeParse(to)] as const;
  if (shadows[0].success && shadows[1].success)
    return mixNumbers(shadows[0].data, shadows[1].data, t);
  const layers = [textLayerSchema.safeParse(from), textLayerSchema.safeParse(to)] as const;
  if (layers[0].success && layers[1].success && layers[0].data.kind === layers[1].data.kind)
    return mixNumbers(layers[0].data, layers[1].data, t);
  return step(from, to, t);
};

/** Lists of the same length blend item by item; otherwise the list changes at the next keyframe. */
const list: Blend = (from, to, t) => {
  if (!Array.isArray(from) || !Array.isArray(to) || from.length !== to.length)
    return step(from, to, t);
  return from.map((value, i) => item(value, to[i], t));
};

export const INTERPOLATORS: { readonly [K in Interpolation]: Blend } = {
  number,
  color,
  point,
  list,
  step,
};

/** The value `t` of the way from `from` to `to`; `t` may pass 1 or go below 0 when an easing overshoots. */
export const blend = (interpolation: Interpolation, from: unknown, to: unknown, t: number) =>
  INTERPOLATORS[interpolation](from, to, t);
