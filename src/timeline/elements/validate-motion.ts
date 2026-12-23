import {
  type Catalogue,
  findProperty,
  PRIMITIVE,
  type PropertyDefinition,
  valueProblem,
} from "../../elements";
import { type EasingLibrary, easingNameProblem } from "./easing";
import {
  type ElementKeyframe,
  isThemeToken,
  type KeyframeTracks,
  type Loops,
  UNIT_TARGETS,
} from "./motion";
import type { Element } from "./schema";
import { resolveTokenValue, type TokenValues, unknownTokenMessage } from "./tokens";

type Problem = { path: string; message: string };

export type MotionContext = {
  catalogue: Catalogue;
  tokens: TokenValues;
  easings: EasingLibrary;
  errors: Problem[];
  warnings: Problem[];
};

/** How messages name the element: `who` like `text "Title"`, `kind` like `a text`. */
export type ElementWords = { who: string; kind: string; settings: string };

/** Why a stored value (plain or a theme token) does not fit a setting; undefined when it fits. */
export const settingValueProblem = (
  def: PropertyDefinition,
  value: unknown,
  tokens: TokenValues,
): string | undefined => {
  const resolved = resolveTokenValue(value, tokens);
  if (!isThemeToken(value)) return valueProblem(def, value);
  if (resolved === undefined) return unknownTokenMessage(value.token, tokens);
  const problem = valueProblem(def, resolved);
  if (problem) return `${problem} (theme token "${value.token}" is ${JSON.stringify(resolved)})`;
  return undefined;
};

type Track = {
  name: string;
  def: PropertyDefinition;
  keys: readonly ElementKeyframe[];
  path: string;
};

const keyProblems = (track: Track, span: number, words: ElementWords, context: MotionContext) => {
  const { name, def, keys, path } = track;
  keys.forEach((key, i) => {
    const at = `${path}.${i}`;
    const previous = keys[i - 1];
    if (previous && key.frame <= previous.frame)
      context.errors.push({
        path: `${at}.frame`,
        message: `${words.who}: ${name} keyframe ${i + 1} is at frame ${key.frame}, not after the one before it (${previous.frame})`,
      });
    if (key.frame > span)
      context.warnings.push({
        path: `${at}.frame`,
        message: `${words.who}: keyframe at frame ${key.frame} is after the element ends (${span} frames)`,
      });
    const wrong = settingValueProblem(def, key.value, context.tokens);
    if (wrong)
      context.errors.push({
        path: `${at}.value`,
        message: `${words.who}: ${def.label} (${name}) ${wrong}`,
      });
    const easing = typeof key.easing === "string" && easingNameProblem(key.easing, context.easings);
    if (easing) context.errors.push({ path: `${at}.easing`, message: `${words.who}: ${easing}` });
  });
};

type Lookup = (name: string, path: string) => PropertyDefinition | undefined;

type Tracks = { tracks: KeyframeTracks; loops: Loops | undefined; path: string; lookup: Lookup };

const tracksProblems = (
  { tracks, loops, path, lookup }: Tracks,
  span: number,
  words: ElementWords,
  context: MotionContext,
) => {
  for (const [name, keys] of Object.entries(tracks)) {
    const at = `${path}.keyframes.${name}`;
    const def = lookup(name, at);
    if (!def) continue;
    if (!def.animatable) {
      context.errors.push({
        path: at,
        message: `${words.who}: ${def.label} (${name}) cannot be animated`,
      });
      continue;
    }
    keyProblems({ name, def, keys, path: at }, span, words, context);
  }
  for (const name of Object.keys(loops ?? {}))
    if (!tracks[name])
      context.errors.push({
        path: `${path}.loops.${name}`,
        message: `${words.who}: ${name} repeats but has no keyframes`,
      });
};

const unknownSetting = (name: string, path: string, words: ElementWords, context: MotionContext) =>
  context.errors.push({
    path,
    message: `${words.who}: "${name}" is not a setting of ${words.kind}. Its settings are: ${words.settings}`,
  });

/** Checks an element's keyframes, loops and per unit animation against the catalogue, with the path of each field. */
export const motionProblems = (
  element: Element,
  path: string,
  span: number,
  words: ElementWords,
  context: MotionContext,
) => {
  const { catalogue } = context;
  const own: Lookup = (name, at) => {
    const def = findProperty(catalogue, name, element.primitive, element.geometry);
    if (!def) unknownSetting(name, at, words, context);
    return def;
  };
  if (element.keyframes || element.loops)
    tracksProblems(
      { tracks: element.keyframes ?? {}, loops: element.loops, path, lookup: own },
      span,
      words,
      context,
    );
  const units = element.units;
  if (!units) return;
  if (element.primitive !== PRIMITIVE.text) {
    context.errors.push({
      path: `${path}.units`,
      message: `${words.who}: only text animates per word, line or letter`,
    });
    return;
  }
  const unit: Lookup = (name, at) => {
    const def = own(name, at);
    if (!def || UNIT_TARGETS.some((t) => t === def.target)) return def;
    context.errors.push({
      path: at,
      message: `${words.who}: ${def.label} (${name}) cannot animate one ${units.by}`,
    });
    return undefined;
  };
  const tracks = {
    tracks: units.keyframes,
    loops: units.loops,
    path: `${path}.units`,
    lookup: unit,
  };
  tracksProblems(tracks, span, words, context);
};
