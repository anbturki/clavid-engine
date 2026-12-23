import {
  allowed,
  type BindingScope,
  type Catalogue,
  type EasingLibrary,
  type Element,
  type ElementKeyframe,
  evaluateBinding,
  INTERPOLATION_OF,
  isBinding,
  isGradient,
  isPoint,
  type LoopMode,
  type Paint,
  type Point,
  type PropertyDefinition,
  propertiesFor,
  resolveTokenValue,
  type Target,
  type TokenValues,
  valueProblem,
} from "../../timeline";
import { valueAt } from "./motion";

export type Setting = { def: PropertyDefinition; value: unknown };

/** An element's values keyed by the allowlisted target they drive; anything outside the catalogue never gets here. */
export type Settings = ReadonlyMap<Target, Setting>;

/** What a value needs at render: the element's own frame, the theme's tokens, the named easings and what bindings read. */
export type Motion = {
  frame: number;
  tokens: TokenValues;
  easings: EasingLibrary;
  binding?: BindingScope;
};

const clamp = (n: number, def: PropertyDefinition) =>
  Math.min(def.range?.max ?? Infinity, Math.max(def.range?.min ?? -Infinity, n));

/** An easing may overshoot past a setting's range (a negative blur would drop the whole filter), so values stay inside it. */
const withinRange = (value: unknown, def: PropertyDefinition) => {
  if (typeof value === "number") return clamp(value, def);
  if (isPoint(value)) return { x: clamp(value.x, def), y: clamp(value.y, def) };
  return value;
};

export const animatedValue = (
  def: PropertyDefinition,
  track: readonly ElementKeyframe[],
  loop: LoopMode | undefined,
  motion: Motion,
) =>
  withinRange(
    valueAt(track, motion.frame, {
      interpolation: INTERPOLATION_OF[def.type],
      loop,
      easings: motion.easings,
      resolve: (value) => resolveTokenValue(value, motion.tokens),
    }),
    def,
  );

/** A bound value inside the setting's range, or nothing when it does not fit, so the default shows instead. */
const boundValue = (def: PropertyDefinition, value: unknown, scope: BindingScope | undefined) => {
  if (!scope) return undefined;
  const bound = withinRange(evaluateBinding(value, scope), def);
  return valueProblem(def, bound) ? undefined : bound;
};

const settingAt = (element: Element, def: PropertyDefinition, motion: Motion) => {
  const track = def.animatable ? element.keyframes?.[def.name] : undefined;
  if (track) return animatedValue(def, track, element.loops?.[def.name], motion);
  const value = element.props[def.name];
  if (isBinding(value)) return boundValue(def, value, motion.binding);
  return resolveTokenValue(value, motion.tokens);
};

/** Keyframes over explicit values over catalogue defaults. Filter functions only apply when set, so an untouched element stays a plain box. */
export const resolveSettings = (
  element: Element,
  catalogue: Catalogue,
  motion: Motion,
): Settings => {
  const settings = new Map<Target, Setting>();
  for (const def of propertiesFor(catalogue, element.primitive, element.geometry)) {
    const value = settingAt(element, def, motion);
    if (value !== undefined) settings.set(def.target, { def, value });
    else if (def.default !== undefined && allowed(def.target).fn === undefined)
      settings.set(def.target, { def, value: def.default });
  }
  return settings;
};

export const settingValue = (settings: Settings, target: Target) => settings.get(target)?.value;

export const numberOf = (settings: Settings, target: Target): number | undefined => {
  const value = settingValue(settings, target);
  return typeof value === "number" ? value : undefined;
};

export const textOf = (settings: Settings, target: Target): string | undefined => {
  const value = settingValue(settings, target);
  return typeof value === "string" ? value : undefined;
};

export const pointOf = (settings: Settings, target: Target): Point | undefined => {
  const value = settingValue(settings, target);
  return isPoint(value) ? value : undefined;
};

export const paintOf = (settings: Settings, target: Target): Paint | undefined => {
  const value = settingValue(settings, target);
  if (typeof value === "string" || isGradient(value)) return value;
  return undefined;
};

export const listOf = (settings: Settings, target: Target): readonly unknown[] => {
  const value = settingValue(settings, target);
  return Array.isArray(value) ? value : [];
};
