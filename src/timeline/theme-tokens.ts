export const COLOR_TOKENS = [
  "primary",
  "secondary",
  "accent",
  "background",
  "surface",
  "foreground",
  "muted",
] as const;
export const FONT_TOKENS = ["fontHeading", "fontBody"] as const;
/** `radius` is a fraction of the canvas's short side; `motion` multiplies animation speed (2 is twice as fast). */
export const NUMBER_TOKENS = ["radius", "motion"] as const;
export const DIRECTIONS = ["ltr", "rtl"] as const;
export type Direction = (typeof DIRECTIONS)[number];
const [LTR, RTL] = DIRECTIONS;
/** Languages whose script is written right to left (CLDR character order "right-to-left"). */
const RTL_LANGUAGES = ["ar", "he", "fa", "ur", "ps", "sd", "ug", "yi", "dv", "ckb"];

/** Loaded after the theme's own fonts so Arabic text never falls back to a system face the render machine may not have. */
export const FALLBACK_FONTS = ["Noto Sans Arabic"] as const;

export type ColorToken = (typeof COLOR_TOKENS)[number];
export type FontToken = (typeof FONT_TOKENS)[number];
export type NumberToken = (typeof NUMBER_TOKENS)[number];

export type Theme = Record<ColorToken | FontToken, string> &
  Record<NumberToken, number> & { locale: string; direction: Direction } & {
    [token: string]: string | number;
  };

export const DEFAULT_THEME: Theme = {
  primary: "#2563EB",
  secondary: "#0EA5E9",
  accent: "#F59E0B",
  background: "#0B1020",
  surface: "#161E33",
  foreground: "#F8FAFC",
  muted: "#94A3B8",
  fontHeading: "Inter",
  fontBody: "Inter",
  radius: 0.02,
  motion: 1,
  locale: "en",
  direction: LTR,
};

/** A family name as a CSS font-family list with the fallbacks. */
export const fontStack = (family: string) =>
  [family, ...FALLBACK_FONTS]
    .map((f) => `"${f}"`)
    .concat("sans-serif")
    .join(", ");

/** Every family the theme names, then the fallbacks: what the stage loads. */
export const themeFonts = (theme: Record<string, string> = {}) => [
  ...new Set([...FONT_TOKENS.map((t) => theme[t] ?? String(DEFAULT_THEME[t])), ...FALLBACK_FONTS]),
];

const isNumberToken = (token: string): token is NumberToken =>
  NUMBER_TOKENS.some((t) => t === token);

const positive = (value: string) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

const isDirection = (value: string): value is Direction => DIRECTIONS.some((d) => d === value);

const canonicalLocale = (locale: string) => {
  try {
    return Intl.getCanonicalLocales(locale)[0];
  } catch {
    return undefined;
  }
};

const directionOf = (locale: string): Direction =>
  RTL_LANGUAGES.includes(locale.split("-")[0]?.toLowerCase() ?? "") ? RTL : LTR;

/** Tokens in a timeline's theme that cannot be used, with the reason. */
export const themeProblems = (theme: Record<string, string> = {}) =>
  Object.entries(theme).flatMap(([token, value]) => {
    if (isNumberToken(token) && positive(value) === undefined)
      return [{ token, message: `${token} must be a positive number, got "${value}"` }];
    if (token === "locale" && !canonicalLocale(value))
      return [
        { token, message: `locale "${value}" is not a BCP 47 language tag like "ar-SA" or "en"` },
      ];
    if (token === "direction" && !isDirection(value))
      return [
        { token, message: `direction must be one of ${DIRECTIONS.join(", ")}, got "${value}"` },
      ];
    return [];
  });

/** The timeline's `theme` over the defaults; `direction` follows the locale unless set; tokens a pack defines for itself pass through as strings. */
export const resolveTheme = (theme: Record<string, string> = {}): Theme => {
  const resolved: Theme = { ...DEFAULT_THEME };
  for (const [token, value] of Object.entries(theme))
    resolved[token] = isNumberToken(token) ? (positive(value) ?? DEFAULT_THEME[token]) : value;
  const locale = canonicalLocale(theme.locale ?? "") ?? DEFAULT_THEME.locale;
  const direction =
    theme.direction && isDirection(theme.direction) ? theme.direction : directionOf(locale);
  const fonts = Object.fromEntries(
    FONT_TOKENS.map((t) => [t, fontStack(theme[t] ?? String(DEFAULT_THEME[t]))]),
  );
  return { ...resolved, ...fonts, locale, direction };
};
