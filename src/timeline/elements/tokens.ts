import { DEFAULT_THEME, NUMBER_TOKENS } from "../theme-tokens";
import { isThemeToken } from "./motion";

/** A theme's token values as element properties read them: raw family names (not font stacks), numbers for number tokens. */
export type TokenValues = Readonly<Record<string, string | number>>;

const asNumber = (token: string, value: string | number) => {
  if (!NUMBER_TOKENS.some((t) => t === token)) return value;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : value;
};

export const tokenValues = (theme: Record<string, string> = {}): TokenValues => {
  const values: Record<string, string | number> = { ...DEFAULT_THEME };
  for (const [token, value] of Object.entries(theme)) values[token] = asNumber(token, value);
  return values;
};

/** A token's value from the theme; plain values pass through; an unknown token gives undefined. */
export const resolveTokenValue = (value: unknown, tokens: TokenValues): unknown => {
  if (!isThemeToken(value)) return value;
  return Object.hasOwn(tokens, value.token) ? tokens[value.token] : undefined;
};

const SHOWN_TOKENS = 20;

export const unknownTokenMessage = (token: string, tokens: TokenValues) =>
  `theme token "${token}" is not in this video's theme. Its tokens are: ${Object.keys(tokens).slice(0, SHOWN_TOKENS).join(", ")}`;
