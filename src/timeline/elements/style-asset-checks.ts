import { isValidPath } from "svg-path-commander/util";
import {
  type Catalogue,
  findProperty,
  PLATFORM_CATALOGUE,
  PRIMITIVE,
  type PropertyDefinition,
  VALUE_TYPE,
  valueProblem,
} from "../../elements";
import { themeProblems } from "../theme-tokens";
import { type EasingLibrary, easingNameProblem } from "./easing";
import { isThemeToken, type TextUnit, UNIT_TARGETS } from "./motion";
import { PLATFORM_EASINGS } from "./platform-style";
import {
  type AnimationPreset,
  isOffsetValue,
  PRESET_UNIT,
  STYLE_ASSET_KIND,
  type StyleAsset,
  styleAssetSchema,
  type TextEffectData,
} from "./style-assets";

export type StyleAssetProblem = { path: string; message: string };
export type StyleAssetCheckOptions = { catalogue?: Catalogue; easings?: EasingLibrary };

type Context = { catalogue: Catalogue; easings: EasingLibrary; problems: StyleAssetProblem[] };

const UNIT_WORDS: { readonly [K in TextUnit]: string } = {
  word: "one word",
  line: "one line",
  letter: "one letter",
};

const labelled = (def: PropertyDefinition) => `${def.label} (${def.name})`;

const isTextUnit = (unit: AnimationPreset["unit"]): unit is TextUnit =>
  unit !== PRESET_UNIT.element && unit !== PRESET_UNIT.children;

const presetProperty = (
  name: string,
  preset: AnimationPreset,
  path: string,
  { catalogue, problems }: Context,
): PropertyDefinition | undefined => {
  const { unit } = preset;
  if (isTextUnit(unit)) {
    const def = findProperty(catalogue, name, PRIMITIVE.text);
    if (!def) {
      problems.push({ path, message: `"${name}" is not a setting of a text` });
      return undefined;
    }
    if (!UNIT_TARGETS.some((t) => t === def.target)) {
      const usable = catalogue.properties
        .filter((d) => d.primitives.includes(PRIMITIVE.text))
        .filter((d) => UNIT_TARGETS.some((t) => t === d.target))
        .map((d) => d.name);
      problems.push({
        path,
        message: `${labelled(def)} cannot animate ${UNIT_WORDS[unit]}: use ${[...new Set(usable)].join(", ")}`,
      });
      return undefined;
    }
    return def;
  }
  const named = catalogue.properties.filter((d) => d.name === name);
  if (named.length === 0) {
    problems.push({ path, message: `"${name}" is not a setting any element has` });
    return undefined;
  }
  return named.find((d) => d.animatable) ?? named[0];
};

const offsetProblem = (def: PropertyDefinition, offset: number | { x: number; y: number }) => {
  if (def.type === VALUE_TYPE.number && typeof offset === "number") return undefined;
  if (def.type === VALUE_TYPE.point && typeof offset !== "number") return undefined;
  if (def.type === VALUE_TYPE.number) return "offset must be a number";
  if (def.type === VALUE_TYPE.point) return 'offset must be a point like { "x": 0, "y": 0 }';
  return "cannot be an offset: only numbers and points move relative to the element";
};

const presetValueProblem = (
  def: PropertyDefinition,
  value: unknown,
  unit: AnimationPreset["unit"],
) => {
  if (isThemeToken(value)) return undefined;
  if (isOffsetValue(value)) {
    if (isTextUnit(unit)) return "cannot be an offset in a per unit preset: write the value itself";
    return offsetProblem(def, value.offset);
  }
  return valueProblem(def, value);
};

const presetProblems = (preset: AnimationPreset, context: Context) => {
  const { problems, easings } = context;
  for (const [name, track] of Object.entries(preset.keyframes)) {
    const at = `data.keyframes.${name}`;
    const def = presetProperty(name, preset, at, context);
    if (!def) continue;
    if (!def.animatable) {
      problems.push({ path: at, message: `${labelled(def)} cannot be animated` });
      continue;
    }
    track.forEach((key, i) => {
      const previous = track[i - 1];
      if (previous && key.at <= previous.at)
        problems.push({
          path: `${at}.${i}.at`,
          message: `keyframe ${i + 1} is at ${key.at}, not after the one before it (${previous.at})`,
        });
      const wrong = presetValueProblem(def, key.value, preset.unit);
      if (wrong) problems.push({ path: `${at}.${i}.value`, message: `${labelled(def)} ${wrong}` });
      const easing = typeof key.easing === "string" && easingNameProblem(key.easing, easings);
      if (easing) problems.push({ path: `${at}.${i}.easing`, message: easing });
    });
  }
  for (const name of Object.keys(preset.loops ?? {}))
    if (!preset.keyframes[name])
      problems.push({
        path: `data.loops.${name}`,
        message: `${name} repeats but has no keyframes`,
      });
};

const textEffectProblems = (effect: TextEffectData, { catalogue, problems }: Context) => {
  for (const [name, value] of Object.entries(effect.props ?? {})) {
    const path = `data.props.${name}`;
    const def = findProperty(catalogue, name, PRIMITIVE.text);
    if (!def) {
      problems.push({ path, message: `"${name}" is not a setting of a text` });
      continue;
    }
    const wrong = isThemeToken(value) ? undefined : valueProblem(def, value);
    if (wrong) problems.push({ path, message: `${labelled(def)} ${wrong}` });
  }
};

const iconProblems = (path: string, { problems }: Context) => {
  if (isValidPath(path)) return;
  problems.push({ path: "data.path", message: 'path must be SVG path data like "M4 12 L20 12"' });
};

const dataProblems = (asset: StyleAsset, context: Context) => {
  switch (asset.kind) {
    case STYLE_ASSET_KIND.animation_preset:
      return presetProblems(asset.data, context);
    case STYLE_ASSET_KIND.text_effect:
      return textEffectProblems(asset.data, context);
    case STYLE_ASSET_KIND.theme:
      for (const { token, message } of themeProblems(asset.data.tokens))
        context.problems.push({ path: `data.tokens.${token}`, message });
      return;
    case STYLE_ASSET_KIND.icon:
      return iconProblems(asset.data.path, context);
    case STYLE_ASSET_KIND.easing:
    case STYLE_ASSET_KIND.font:
      return;
  }
};

/** Why a style asset cannot be saved, each with the path of the field to fix; empty when it can. */
export const styleAssetProblems = (
  input: unknown,
  options: StyleAssetCheckOptions = {},
): StyleAssetProblem[] => {
  const parsed = styleAssetSchema.safeParse(input);
  if (!parsed.success)
    return parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
  const context: Context = {
    catalogue: options.catalogue ?? PLATFORM_CATALOGUE,
    easings: options.easings ?? PLATFORM_EASINGS,
    problems: [],
  };
  dataProblems(parsed.data, context);
  return context.problems;
};
