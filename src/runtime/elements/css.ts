import {
  allowed,
  FORMAT,
  type Format,
  fontStack,
  GRADIENT_KIND,
  type Gradient,
  isColor,
  isGradient,
  isPoint,
  SURFACE,
  type Surface,
  shadowSchema,
} from "../../timeline";
import type { Settings } from "./settings";

const DEFAULT_GRADIENT_ANGLE = 180;

const camel = (property: string) =>
  property.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

const percent = (fraction: number) => `${fraction * 100}%`;

export const gradientCss = (gradient: Gradient) => {
  const stops = gradient.stops.map((s) => `${s.color} ${percent(s.at)}`).join(", ");
  if (gradient.gradient === GRADIENT_KIND.radial)
    return `radial-gradient(ellipse at center, ${stops})`;
  return `linear-gradient(${gradient.angle ?? DEFAULT_GRADIENT_ANGLE}deg, ${stops})`;
};

const shadowsCss = (value: unknown) =>
  (Array.isArray(value) ? value : [])
    .flatMap((item) => {
      const shadow = shadowSchema.safeParse(item);
      return shadow.success ? [shadow.data] : [];
    })
    .map((s) => `drop-shadow(${s.x}px ${s.y}px ${s.blur}px ${s.color})`)
    .join(" ");

const safeFamily = (family: string) => family.replace(/["\\;{}]/g, "").trim();

/** The CSS text for one value; undefined when the value does not fit the format, so nothing is written. */
export const formatValue = (format: Format, value: unknown): string | undefined => {
  switch (format) {
    case FORMAT.px:
      return typeof value === "number" ? `${value}px` : undefined;
    case FORMAT.deg:
      return typeof value === "number" ? `${value}deg` : undefined;
    case FORMAT.number:
      return typeof value === "number" ? String(value) : undefined;
    case FORMAT.keyword:
      return typeof value === "string" ? value : undefined;
    case FORMAT.color:
      return isColor(value) ? value : undefined;
    case FORMAT.paint:
      if (isGradient(value)) return gradientCss(value);
      return isColor(value) ? value : undefined;
    case FORMAT["fraction-point"]:
      return isPoint(value) ? `${percent(value.x)} ${percent(value.y)}` : undefined;
    case FORMAT["scale-point"]:
      return isPoint(value) ? `${value.x} ${value.y}` : undefined;
    case FORMAT["font-family"]:
      return typeof value === "string" ? fontStack(safeFamily(value)) : undefined;
    case FORMAT.shadows:
      return shadowsCss(value) || undefined;
    case FORMAT.numbers:
      return Array.isArray(value)
        ? value.filter((n) => typeof n === "number").join(" ")
        : undefined;
    case FORMAT.raw:
      return undefined;
  }
};

const functionCall = (fn: string, format: Format, text: string) =>
  format === FORMAT.shadows ? text : `${fn}(${text})`;

/** Writes every setting on one surface as React style entries; function targets (`filter.blur`) join into one property. */
export const styleOf = (
  settings: Settings,
  surface: Surface = SURFACE.css,
): Record<string, string> => {
  const style: Record<string, string> = {};
  for (const [target, { value }] of settings) {
    const entry = allowed(target);
    if (entry.surface !== surface) continue;
    const mapped = typeof value === "string" ? entry.keywordCss?.[value] : undefined;
    const text = mapped ?? formatValue(entry.format, value);
    if (text === undefined) continue;
    const key = camel(entry.property);
    if (entry.fn === undefined) style[key] = text;
    else
      style[key] = [style[key], functionCall(entry.fn, entry.format, text)]
        .filter(Boolean)
        .join(" ");
  }
  return style;
};
