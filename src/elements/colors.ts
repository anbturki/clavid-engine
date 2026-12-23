/// <reference path="../types/normalize-colors.d.ts" />
/**
 * CSS colour parsing for `interpolateColors` (remotion.dev/docs/interpolate-colors) and for checking colour values.
 * Legacy notations parse with @react-native/normalize-colors (MIT), the parser Remotion's colours descend from;
 * lab, lch, oklab and oklch convert with the CSS Color Module Level 4 sample code.
 * This software includes material derived from CSS Color Module Level 4 (https://drafts.csswg.org/css-color-4/).
 * Copyright © 2026 World Wide Web Consortium. https://www.w3.org/copyright/software-license-2023/
 */
import normalizeColor from "@react-native/normalize-colors";

export type Rgba = [r: number, g: number, b: number, a: number];
type Vec3 = [number, number, number];
type Matrix = [Vec3, Vec3, Vec3];

const multiply = (m: Matrix, [x, y, z]: Vec3): Vec3 => [
  m[0][0] * x + m[0][1] * y + m[0][2] * z,
  m[1][0] * x + m[1][1] * y + m[1][2] * z,
  m[2][0] * x + m[2][1] * y + m[2][2] * z,
];

const D50: Vec3 = [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585];
const D50_TO_D65: Matrix = [
  [0.955473421488075, -0.02309845494876471, 0.06325924320057072],
  [-0.0283697093338637, 1.0099953980813041, 0.021041441191917323],
  [0.012314014864481998, -0.020507649298898964, 1.330365926242124],
];
const XYZ_TO_LINEAR_SRGB: Matrix = [
  [12831 / 3959, -329 / 214, -1974 / 3959],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [705 / 12673, -2585 / 12673, 705 / 667],
];
const OKLAB_TO_LMS: Matrix = [
  [1, 0.3963377773761749, 0.2158037573099136],
  [1, -0.1055613458156586, -0.0638541728258133],
  [1, -0.0894841775298119, -1.2914855480194092],
];
const LMS_TO_XYZ: Matrix = [
  [1.2268798758459243, -0.5578149944602171, 0.2813910456659647],
  [-0.0405757452148008, 1.112286803280317, -0.0717110580655164],
  [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816],
];
const LAB_KAPPA = 24389 / 27;
const LAB_EPSILON = 216 / 24389;

const labToXyzD50 = ([l, a, b]: Vec3): Vec3 => {
  const fy = (l + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;
  const xyz: Vec3 = [
    fx ** 3 > LAB_EPSILON ? fx ** 3 : (116 * fx - 16) / LAB_KAPPA,
    l > LAB_KAPPA * LAB_EPSILON ? fy ** 3 : l / LAB_KAPPA,
    fz ** 3 > LAB_EPSILON ? fz ** 3 : (116 * fz - 16) / LAB_KAPPA,
  ];
  return [xyz[0] * D50[0], xyz[1] * D50[1], xyz[2] * D50[2]];
};

const oklabToXyzD65 = (lab: Vec3): Vec3 => {
  const [l, m, s] = multiply(OKLAB_TO_LMS, lab);
  return multiply(LMS_TO_XYZ, [l ** 3, m ** 3, s ** 3]);
};

const polar = ([l, c, h]: Vec3): Vec3 => [
  l,
  c * Math.cos((h * Math.PI) / 180),
  c * Math.sin((h * Math.PI) / 180),
];

const gamma = (v: number) => {
  const abs = Math.abs(v);
  return abs > 0.0031308 ? Math.sign(v) * (1.055 * abs ** (1 / 2.4) - 0.055) : 12.92 * v;
};

/** Out-of-gamut colours clip to the sRGB cube. */
const xyzD65ToRgb = (xyz: Vec3): Vec3 =>
  multiply(XYZ_TO_LINEAR_SRGB, xyz).map((c) => Math.min(1, Math.max(0, gamma(c))) * 255) as Vec3;

export const CSS4_FUNCTIONS = ["lab", "lch", "oklab", "oklch"] as const;
type Css4Function = (typeof CSS4_FUNCTIONS)[number];
const [LAB, LCH, , OKLCH] = CSS4_FUNCTIONS;

/** What 100% means per channel (CSS Color 4 "Percent reference range"). */
const PERCENT_OF: Record<Css4Function, Vec3> = {
  lab: [100, 125, 125],
  lch: [100, 150, 1],
  oklab: [1, 0.4, 0.4],
  oklch: [1, 0.4, 1],
};

const HUE_UNITS: Record<string, number> = {
  "": 1,
  deg: 1,
  grad: 0.9,
  rad: 180 / Math.PI,
  turn: 360,
};

const component = (token: string, percentOf: number, hue: boolean): number => {
  if (token === "none") return 0;
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%|deg|grad|rad|turn)?$/.exec(token);
  if (!match) throw new Error(`"${token}" is not a colour component`);
  const value = Number(match[1]);
  const unit = match[2] ?? "";
  if (unit === "%") return hue ? Number.NaN : (value / 100) * percentOf;
  if (hue) return value * (HUE_UNITS[unit] ?? Number.NaN);
  return unit === "" ? value : Number.NaN;
};

const CSS4_SYNTAX = /^(lab|lch|oklab|oklch)\(\s*([^)]*?)\s*\)$/;

const parseCss4 = (color: string): Rgba | undefined => {
  const match = CSS4_SYNTAX.exec(color);
  if (!match) return undefined;
  const name = match[1] as Css4Function;
  const [channels = "", alphaPart] = (match[2] ?? "").split("/").map((p) => p.trim());
  const tokens = channels.split(/\s+/);
  if (tokens.length !== 3) return undefined;
  const hueAt = name === LCH || name === OKLCH ? 2 : -1;
  const percentOf = PERCENT_OF[name];
  const values = tokens.map((t, i) => component(t, percentOf[i] ?? 1, i === hueAt)) as Vec3;
  const alpha = alphaPart === undefined ? 1 : component(alphaPart, 1, false);
  if ([...values, alpha].some(Number.isNaN)) return undefined;
  const xyz =
    name === LAB || name === LCH
      ? multiply(D50_TO_D65, labToXyzD50(name === LCH ? polar(values) : values))
      : oklabToXyzD65(name === OKLCH ? polar(values) : values);
  return [...xyzD65ToRgb(xyz), Math.min(1, Math.max(0, alpha))];
};

/** normalizeColor matches functions anywhere in the string, so text around a colour has to be refused first. */
const SINGLE_COLOR = /^(?:#[0-9a-f]{3,8}|[a-z]+|[a-z]+\([^()\\]*\))$/;

/** Any CSS colour as [r, g, b] in 0..255 and alpha in 0..1. */
export const parseColor = (color: string): Rgba => {
  const lower = color.trim().toLowerCase();
  if (!SINGLE_COLOR.test(lower)) throw new Error(`"${color}" is not a single colour`);
  const packed = normalizeColor(lower);
  if (packed !== null)
    return [
      (packed >>> 24) & 255,
      (packed >>> 16) & 255,
      (packed >>> 8) & 255,
      (packed & 255) / 255,
    ];
  const css4 = parseCss4(lower);
  if (!css4) throw new Error(`"${color}" is not a colour interpolateColors understands`);
  return css4;
};
