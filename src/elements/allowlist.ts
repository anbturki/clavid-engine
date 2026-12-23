import {
  ALIGN_MODES,
  JUSTIFY_MODES,
  LAYOUT_MODES,
  PINS,
  PLACEMENTS,
  SIZINGS,
  TEXT_FITS,
  WRAP_MODES,
} from "./layout";
import { STAGGER_ORDERS } from "./motion";
import { VALUE_TYPE, type ValueType } from "./values";

/** Where the renderer writes a target: the element's CSS box, the shape's SVG path, the geometry maths, the element's content, the repeater, the stacked text layers, or the layout maths. */
export const SURFACES = [
  "css",
  "svg",
  "geometry",
  "content",
  "structure",
  "text-layers",
  "layout",
] as const;
export type Surface = (typeof SURFACES)[number];
export const SURFACE: { readonly [K in Surface]: K } = {
  css: "css",
  svg: "svg",
  geometry: "geometry",
  content: "content",
  structure: "structure",
  "text-layers": "text-layers",
  layout: "layout",
};

/** How the renderer turns a value into the text CSS or SVG takes. */
export const FORMATS = [
  "px",
  "deg",
  "number",
  "keyword",
  "color",
  "paint",
  "fraction-point",
  "scale-point",
  "font-family",
  "shadows",
  "numbers",
  "raw",
] as const;
export type Format = (typeof FORMATS)[number];
export const FORMAT: { readonly [K in Format]: K } = {
  px: "px",
  deg: "deg",
  number: "number",
  keyword: "keyword",
  color: "color",
  paint: "paint",
  "fraction-point": "fraction-point",
  "scale-point": "scale-point",
  "font-family": "font-family",
  shadows: "shadows",
  numbers: "numbers",
  raw: "raw",
};

export const BLEND_MODES = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
] as const;

export type AllowedTarget = {
  surface: Surface;
  /** The CSS property or SVG attribute written; `fn` names the function inside it (`filter: blur()`). */
  property: string;
  fn?: string;
  format: Format;
  accepts: ValueType;
  keywords?: readonly string[];
  /** CSS written for a keyword when it differs from the keyword itself. */
  keywordCss?: Readonly<Record<string, string>>;
};

const css = (
  property: string,
  format: Format,
  accepts: ValueType,
  keywords?: readonly string[],
): AllowedTarget => ({ surface: SURFACE.css, property, format, accepts, keywords });
const filter = (property: string, fn: string, format: Format, accepts: ValueType) => ({
  surface: SURFACE.css,
  property,
  fn,
  format,
  accepts,
});
const svg = (
  property: string,
  format: Format,
  accepts: ValueType,
  keywords?: readonly string[],
): AllowedTarget => ({ surface: SURFACE.svg, property, format, accepts, keywords });
const geometry = (property: string, accepts: ValueType): AllowedTarget => ({
  surface: SURFACE.geometry,
  property,
  format: FORMAT.raw,
  accepts,
});
const structure = (property: string, accepts: ValueType, keywords?: readonly string[]) => ({
  surface: SURFACE.structure,
  property,
  format: keywords ? FORMAT.keyword : FORMAT.raw,
  accepts,
  keywords,
});
/** Layout maths reads these; `property` names the CSS it ends up as, where there is one. */
const layout = (property: string, accepts: ValueType, keywords?: readonly string[]) => ({
  surface: SURFACE.layout,
  property,
  format: keywords ? FORMAT.keyword : FORMAT.raw,
  accepts,
  keywords,
});
const { number, color, point, paint, list, text, choice, toggle } = VALUE_TYPE;

/**
 * Everything the element renderer may write. A property definition names one of these as its target;
 * a definition naming anything else is refused, so catalogue data can never reach an arbitrary style.
 */
export const ALLOWLIST = {
  left: css("left", FORMAT.px, number),
  top: css("top", FORMAT.px, number),
  width: css("width", FORMAT.px, number),
  height: css("height", FORMAT.px, number),
  rotate: css("rotate", FORMAT.deg, number),
  scale: css("scale", FORMAT["scale-point"], point),
  "transform-origin": css("transform-origin", FORMAT["fraction-point"], point),
  "transform.translateZ": filter("transform", "translateZ", FORMAT.px, number),
  "transform.rotateX": filter("transform", "rotateX", FORMAT.deg, number),
  "transform.rotateY": filter("transform", "rotateY", FORMAT.deg, number),
  perspective: css("perspective", FORMAT.px, number),
  "transform-style": css("transform-style", FORMAT.keyword, choice, ["flat", "preserve-3d"]),
  "backface-visibility": css("backface-visibility", FORMAT.keyword, choice, ["visible", "hidden"]),
  opacity: css("opacity", FORMAT.number, number),
  "mix-blend-mode": css("mix-blend-mode", FORMAT.keyword, choice, BLEND_MODES),
  // "visible" inherits, so a hidden group hides everything inside it even when a child says visible.
  visibility: {
    ...css("visibility", FORMAT.keyword, choice, ["visible", "hidden"]),
    keywordCss: { visible: "inherit" },
  },
  overflow: css("overflow", FORMAT.keyword, choice, ["visible", "hidden"]),
  background: css("background", FORMAT.paint, paint),
  "border-radius": css("border-radius", FORMAT.px, number),
  "border-width": css("border-width", FORMAT.px, number),
  "border-color": css("border-color", FORMAT.color, color),
  "filter.blur": filter("filter", "blur", FORMAT.px, number),
  "filter.brightness": filter("filter", "brightness", FORMAT.number, number),
  "filter.contrast": filter("filter", "contrast", FORMAT.number, number),
  "filter.saturate": filter("filter", "saturate", FORMAT.number, number),
  "filter.hue-rotate": filter("filter", "hue-rotate", FORMAT.deg, number),
  "filter.grayscale": filter("filter", "grayscale", FORMAT.number, number),
  "filter.sepia": filter("filter", "sepia", FORMAT.number, number),
  "filter.invert": filter("filter", "invert", FORMAT.number, number),
  "filter.drop-shadow": filter("filter", "drop-shadow", FORMAT.shadows, list),
  "backdrop-filter.blur": filter("backdrop-filter", "blur", FORMAT.px, number),
  "flex-grow": css("flex-grow", FORMAT.number, number),
  "flex-shrink": css("flex-shrink", FORMAT.number, number),
  "align-self": css("align-self", FORMAT.keyword, choice, [
    "auto",
    "flex-start",
    "center",
    "flex-end",
    "stretch",
  ]),
  order: css("order", FORMAT.number, number),
  margin: css("margin", FORMAT.px, number),
  color: css("color", FORMAT.color, color),
  "font-family": css("font-family", FORMAT["font-family"], text),
  "font-size": css("font-size", FORMAT.px, number),
  "font-weight": css("font-weight", FORMAT.number, number),
  "font-style": css("font-style", FORMAT.keyword, choice, ["normal", "italic"]),
  "letter-spacing": css("letter-spacing", FORMAT.px, number),
  "line-height": css("line-height", FORMAT.number, number),
  "text-align": css("text-align", FORMAT.keyword, choice, [
    "start",
    "center",
    "end",
    "justify",
    "left",
    "right",
  ]),
  "justify-content": css("justify-content", FORMAT.keyword, choice, [
    "flex-start",
    "center",
    "flex-end",
  ]),
  "text-transform": css("text-transform", FORMAT.keyword, choice, [
    "none",
    "uppercase",
    "lowercase",
    "capitalize",
  ]),
  "text-decoration-line": css("text-decoration-line", FORMAT.keyword, choice, [
    "none",
    "underline",
    "line-through",
    "overline",
  ]),
  "text-wrap": css("text-wrap", FORMAT.keyword, choice, ["wrap", "nowrap", "balance", "pretty"]),
  "font-variant-numeric": css("font-variant-numeric", FORMAT.keyword, choice, [
    "normal",
    "tabular-nums",
    "proportional-nums",
  ]),
  "object-fit": css("object-fit", FORMAT.keyword, choice, ["cover", "contain", "fill"]),
  "object-position": css("object-position", FORMAT["fraction-point"], point),
  fill: svg("fill", FORMAT.paint, paint),
  "fill-opacity": svg("fill-opacity", FORMAT.number, number),
  "fill-rule": svg("fill-rule", FORMAT.keyword, choice, ["nonzero", "evenodd"]),
  stroke: svg("stroke", FORMAT.paint, paint),
  "stroke-width": svg("stroke-width", FORMAT.number, number),
  "stroke-opacity": svg("stroke-opacity", FORMAT.number, number),
  "stroke-linecap": svg("stroke-linecap", FORMAT.keyword, choice, ["butt", "round", "square"]),
  "stroke-linejoin": svg("stroke-linejoin", FORMAT.keyword, choice, ["miter", "round", "bevel"]),
  "stroke-dasharray": svg("stroke-dasharray", FORMAT.numbers, list),
  "stroke-dashoffset": svg("stroke-dashoffset", FORMAT.number, number),
  "trim-start": svg("stroke-dasharray", FORMAT.raw, number),
  "trim-end": svg("stroke-dasharray", FORMAT.raw, number),
  "corner-radius": geometry("rx", number),
  "arc-start": geometry("arc-start", number),
  "arc-end": geometry("arc-end", number),
  sides: geometry("sides", number),
  "inner-radius": geometry("inner-radius", number),
  d: geometry("d", text),
  points: geometry("points", list),
  text: { surface: SURFACE.content, property: "text", format: FORMAT.raw, accepts: text },
  src: { surface: SURFACE.content, property: "src", format: FORMAT.raw, accepts: text },
  dir: {
    surface: SURFACE.content,
    property: "dir",
    format: FORMAT.keyword,
    accepts: choice,
    keywords: ["auto", "ltr", "rtl"],
  },
  "repeat-count": structure("count", number),
  "repeat-offset": structure("offset", point),
  "repeat-items": structure("items", list),
  "repeat-stagger": structure("stagger", number),
  "repeat-order": structure("order", choice, STAGGER_ORDERS),
  layout: layout("flex-direction", choice, LAYOUT_MODES),
  "layout-gap": layout("gap", number),
  "layout-padding": layout("padding", number),
  "layout-justify": layout("justify-content", choice, JUSTIFY_MODES),
  "layout-align": layout("align-items", choice, ALIGN_MODES),
  "layout-wrap": layout("flex-wrap", choice, WRAP_MODES),
  "width-sizing": layout("width", choice, SIZINGS),
  "height-sizing": layout("height", choice, SIZINGS),
  placement: layout("position", choice, PLACEMENTS),
  "safe-pin": layout("safe-pin", choice, PINS),
  "text-fit": layout("font-size", choice, TEXT_FITS),
  "text-fit-min": layout("font-size", number),
  "text-fit-shared": layout("font-size", toggle),
  "text-layers": {
    surface: SURFACE["text-layers"],
    property: "text-layers",
    format: FORMAT.raw,
    accepts: list,
  },
} as const satisfies Record<string, AllowedTarget>;

export type Target = keyof typeof ALLOWLIST;
export const ASSET_TARGET: Target = "src";
export const TEXT_TARGET: Target = "text";
export const isTarget = (value: string): value is Target => Object.hasOwn(ALLOWLIST, value);
export const allowed = (target: Target): AllowedTarget => ALLOWLIST[target];
