import { z } from "zod";
import { parseColor } from "./colors";

/** What kind of value a property holds. */
export const VALUE_TYPES = [
  "number",
  "color",
  "point",
  "paint",
  "list",
  "text",
  "choice",
  "toggle",
] as const;
export type ValueType = (typeof VALUE_TYPES)[number];
export const VALUE_TYPE: { readonly [K in ValueType]: K } = {
  number: "number",
  color: "color",
  point: "point",
  paint: "paint",
  list: "list",
  text: "text",
  choice: "choice",
  toggle: "toggle",
};

/** How a value moves between two keyframes: numbers blend, colours blend per channel, points per axis, lists per item, the rest jump. */
export const INTERPOLATIONS = ["number", "color", "point", "list", "step"] as const;
export type Interpolation = (typeof INTERPOLATIONS)[number];
export const INTERPOLATION_OF: { readonly [K in ValueType]: Interpolation } = {
  number: "number",
  color: "color",
  point: "point",
  paint: "color",
  list: "list",
  text: "step",
  choice: "step",
  toggle: "step",
};

/** What one item of a `list` property is; an `entry` is a number, a text or a record of them, as a repeater's items. */
export const LIST_ITEMS = ["number", "point", "shadow", "text-layer", "entry"] as const;
export type ListItem = (typeof LIST_ITEMS)[number];
export const LIST_ITEM: { readonly [K in ListItem]: K } = {
  number: "number",
  point: "point",
  shadow: "shadow",
  "text-layer": "text-layer",
  entry: "entry",
};

export const GRADIENT_KINDS = ["linear", "radial"] as const;
export type GradientKind = (typeof GRADIENT_KINDS)[number];
export const GRADIENT_KIND: { readonly [K in GradientKind]: K } = {
  linear: "linear",
  radial: "radial",
};

/** A text style layer; layers stack from index 0 at the bottom, the text's own colour on top. */
export const TEXT_LAYER_KINDS = ["fill", "outline", "shadow", "box"] as const;
export type TextLayerKind = (typeof TEXT_LAYER_KINDS)[number];
export const TEXT_LAYER_KIND: { readonly [K in TextLayerKind]: K } = {
  fill: "fill",
  outline: "outline",
  shadow: "shadow",
  box: "box",
};

export const isColor = (value: unknown): value is string => {
  if (typeof value !== "string" || value.trim() === "") return false;
  try {
    parseColor(value);
    return true;
  } catch {
    return false;
  }
};

const PAINT_FUNCTIONS: readonly string[] = [
  "rgb",
  "rgba",
  "hsl",
  "hsla",
  "hwb",
  "lab",
  "lch",
  "oklab",
  "oklch",
  "color",
  "color-mix",
  "light-dark",
  "linear-gradient",
  "radial-gradient",
  "conic-gradient",
  "repeating-linear-gradient",
  "repeating-radial-gradient",
  "repeating-conic-gradient",
  "calc",
  "min",
  "max",
  "clamp",
  "var",
];
const FUNCTION_NAMES = /([^\s(),]*)\(/g;

/** CSS for a `background` that cannot load anything: known functions only, and no escapes that could spell another one. */
export const isPaintCss = (value: string): boolean => {
  if (value.trim() === "" || value.includes("\\")) return false;
  const names = [...value.toLowerCase().matchAll(FUNCTION_NAMES)].map((match) => match[1] ?? "");
  return names.every((name) => name === "" || PAINT_FUNCTIONS.includes(name));
};
export const PAINT_CSS_MESSAGE = 'must be a colour like "#1D4ED8" or a CSS gradient';

const color = z.string().refine(isColor);
export const pointSchema = z.strictObject({ x: z.number(), y: z.number() });
export const gradientSchema = z.strictObject({
  gradient: z.enum(GRADIENT_KINDS),
  angle: z.number().optional(),
  stops: z.array(z.strictObject({ color, at: z.number().min(0).max(1) })).min(2),
});
export const shadowSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
  blur: z.number().min(0),
  color,
});
export const textLayerSchema = z.strictObject({
  kind: z.enum(TEXT_LAYER_KINDS),
  color,
  width: z.number().min(0).optional(),
  blur: z.number().min(0).optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  padding: z.number().min(0).optional(),
  radius: z.number().min(0).optional(),
});

const FIELD_NAME = /^[a-zA-Z][a-zA-Z0-9]*$/;
const scalarSchema = z.union([z.number(), z.string()]);
export const entrySchema = z.union([
  scalarSchema,
  z.record(z.string().regex(FIELD_NAME), scalarSchema),
]);

export type Point = z.infer<typeof pointSchema>;
export type Entry = z.infer<typeof entrySchema>;
export type Gradient = z.infer<typeof gradientSchema>;
export type Paint = string | Gradient;
export type Shadow = z.infer<typeof shadowSchema>;
export type TextLayer = z.infer<typeof textLayerSchema>;
export type ListValue =
  | readonly number[]
  | readonly Point[]
  | readonly Shadow[]
  | readonly TextLayer[]
  | readonly Entry[];
/** A value written straight into a property. Theme tokens and bindings join this union later. */
export type PlainValue = number | string | boolean | Point | Gradient | ListValue;

export const isPoint = (value: unknown): value is Point => pointSchema.safeParse(value).success;
export const isGradient = (value: unknown): value is Gradient =>
  gradientSchema.safeParse(value).success;

export const ITEM_SCHEMAS: { readonly [K in ListItem]: z.ZodType } = {
  number: z.number(),
  point: pointSchema,
  shadow: shadowSchema,
  "text-layer": textLayerSchema,
  entry: entrySchema,
};

const ITEM_WORDS: { readonly [K in ListItem]: string } = {
  number: "numbers",
  point: 'points like { "x": 0, "y": 0 }',
  shadow: 'shadows like { "x": 0, "y": 8, "blur": 16, "color": "#00000080" }',
  "text-layer": `text layers like { "kind": "outline", "color": "#000", "width": 4 } (kind: ${TEXT_LAYER_KINDS.join(", ")})`,
  entry: 'items like "Plan", 42 or { "title": "Plan", "value": 42 }',
};

export type ValueRange = { min?: number; max?: number; options?: readonly string[] };
export type ValueShape = { type: ValueType; item?: ListItem; range?: ValueRange };

const within = (n: number, range: ValueRange | undefined) =>
  (range?.min === undefined || n >= range.min) && (range?.max === undefined || n <= range.max);

const rangeWords = (range: ValueRange | undefined) => {
  if (range?.min !== undefined && range.max !== undefined)
    return `between ${range.min} and ${range.max}`;
  if (range?.min !== undefined) return `at least ${range.min}`;
  return `at most ${range?.max}`;
};

const numberProblem = (value: unknown, range: ValueRange | undefined) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return "must be a number";
  if (!within(value, range)) return `must be ${rangeWords(range)}, got ${value}`;
  return undefined;
};

const pointProblem = (value: unknown, range: ValueRange | undefined) => {
  if (!isPoint(value)) return 'must be a point like { "x": 0, "y": 0 }';
  if (!within(value.x, range) || !within(value.y, range))
    return `must have x and y ${rangeWords(range)}`;
  return undefined;
};

const listProblem = (value: unknown, shape: ValueShape) => {
  const item = shape.item ?? LIST_ITEM.number;
  if (!Array.isArray(value)) return `must be a list of ${ITEM_WORDS[item]}`;
  const bad = value.findIndex((v) => !ITEM_SCHEMAS[item].safeParse(v).success);
  if (bad >= 0) return `item ${bad + 1} is not right: the list holds ${ITEM_WORDS[item]}`;
  if (item === LIST_ITEM.number && value.some((n) => !within(n, shape.range)))
    return `every number must be ${rangeWords(shape.range)}`;
  if (item === LIST_ITEM.point) {
    const outside = value.findIndex((p) => pointProblem(p, shape.range) !== undefined);
    if (outside >= 0) return `point ${outside + 1} ${pointProblem(value[outside], shape.range)}`;
  }
  return undefined;
};

/** Why a plain value does not fit a property, in words a person can act on; undefined when it fits. */
export const valueProblem = (shape: ValueShape, value: unknown): string | undefined => {
  switch (shape.type) {
    case VALUE_TYPE.number:
      return numberProblem(value, shape.range);
    case VALUE_TYPE.color:
      return isColor(value) ? undefined : 'must be a colour like "#1D4ED8" or "rgb(29 78 216)"';
    case VALUE_TYPE.point:
      return pointProblem(value, shape.range);
    case VALUE_TYPE.paint:
      if (isColor(value) || isGradient(value)) return undefined;
      return `must be a colour or a gradient like { "gradient": "linear", "angle": 90, "stops": [{ "color": "#000", "at": 0 }, { "color": "#fff", "at": 1 }] } (gradient: ${GRADIENT_KINDS.join(", ")})`;
    case VALUE_TYPE.list:
      return listProblem(value, shape);
    case VALUE_TYPE.text:
      if (typeof value !== "string") return "must be text";
      if (shape.range?.max !== undefined && value.length > shape.range.max)
        return `must be at most ${shape.range.max} characters`;
      return undefined;
    case VALUE_TYPE.choice: {
      const options = shape.range?.options ?? [];
      if (typeof value === "string" && options.includes(value)) return undefined;
      return `must be one of ${options.join(", ")}`;
    }
    case VALUE_TYPE.toggle:
      return typeof value === "boolean" ? undefined : "must be true or false";
  }
};
