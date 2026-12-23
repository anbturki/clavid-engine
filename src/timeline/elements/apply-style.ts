import { pathToString, transformPath } from "svg-path-commander/util";
import {
  type Catalogue,
  findProperty,
  GEOMETRY,
  isPoint,
  PLATFORM_CATALOGUE,
  type Point,
  PRIMITIVE,
  PRIMITIVE_LABELS,
  type Primitive,
} from "../../elements";
import type { EasingCurve } from "./easing";
import {
  type ElementKeyframe,
  type KeyframeTracks,
  type TextUnit,
  unitStaggerIndex,
} from "./motion";
import type { Element } from "./schema";
import {
  type AnimationPreset,
  isOffsetValue,
  PRESET_PHASE,
  PRESET_UNIT,
  STYLE_ASSET_KIND,
  type StyleAsset,
  type StyleAssetOf,
  type TextEffectData,
} from "./style-assets";

export type ApplyOptions = {
  /** Frame, relative to the element's start, where a preset begins. */
  start?: number;
  /** Frames a preset lasts; the preset's own duration when absent. */
  duration?: number;
  /** For an easing: the one setting whose keyframes take it; every keyframe when absent. */
  property?: string;
  catalogue?: Catalogue;
};

type Window = { start: number; duration: number };

const needs = (element: Element, primitive: Primitive, what: string) => {
  if (element.primitive !== primitive)
    throw new Error(
      `${what} works only on a ${PRIMITIVE_LABELS[primitive]}, and "${element.name}" is a ${PRIMITIVE_LABELS[element.primitive]}`,
    );
};

const ownValue = (element: Element, name: string, catalogue: Catalogue): unknown =>
  element.props[name] ??
  findProperty(catalogue, name, element.primitive, element.geometry)?.default;

const addOffset = (own: unknown, offset: number | Point): number | Point => {
  if (typeof offset === "number") return (typeof own === "number" ? own : 0) + offset;
  const base = isPoint(own) ? own : { x: 0, y: 0 };
  return { x: base.x + offset.x, y: base.y + offset.y };
};

const frameOf = (at: number, { start, duration }: Window) => start + Math.round(at * duration);

const presetTracks = (
  preset: AnimationPreset,
  window: Window,
  resolve: (name: string, value: unknown) => unknown,
): KeyframeTracks =>
  Object.fromEntries(
    Object.entries(preset.keyframes).map(([name, track]) => [
      name,
      track.map(
        (key): ElementKeyframe => ({
          frame: frameOf(key.at, window),
          value: structuredClone(resolve(name, key.value)),
          easing: structuredClone(key.easing),
        }),
      ),
    ]),
  );

/** New keyframes replace the old ones inside their window; the rest stay. */
const merge = (existing: KeyframeTracks | undefined, added: KeyframeTracks): KeyframeTracks => {
  const tracks: KeyframeTracks = { ...existing };
  for (const [name, keys] of Object.entries(added)) {
    const first = keys[0]?.frame ?? 0;
    const last = keys.at(-1)?.frame ?? first;
    const kept = (tracks[name] ?? []).filter((k) => k.frame < first || k.frame > last);
    tracks[name] = [...kept, ...keys].sort((a, b) => a.frame - b.frame);
  }
  return tracks;
};

const onElement = (
  element: Element,
  preset: AnimationPreset,
  window: Window,
  catalogue: Catalogue,
): Element => {
  const resolve = (name: string, value: unknown) =>
    isOffsetValue(value) ? addOffset(ownValue(element, name, catalogue), value.offset) : value;
  const keyframes = merge(element.keyframes, presetTracks(preset, window, resolve));
  const loops = preset.loops ? { ...element.loops, ...preset.loops } : element.loops;
  return { ...element, keyframes, loops };
};

const onChildren = (
  element: Element,
  preset: AnimationPreset,
  window: Window,
  catalogue: Catalogue,
): Element => {
  const children = element.children ?? [];
  const stagger = preset.stagger ?? 0;
  return {
    ...element,
    children: children.map((child, i) => {
      const delay = Math.round(unitStaggerIndex(i, children.length, preset.order) * stagger);
      const start = Math.max(0, window.start + delay - (child.start ?? 0));
      return onElement(child, preset, { ...window, start }, catalogue);
    }),
  };
};

const onTextUnits = (
  element: Element,
  preset: AnimationPreset,
  by: TextUnit,
  window: Window,
): Element => {
  needs(element, PRIMITIVE.text, `a per ${by} animation`);
  return {
    ...element,
    units: {
      by,
      stagger: preset.stagger ?? 0,
      order: preset.order,
      keyframes: presetTracks(preset, window, (_, value) => value),
      loops: structuredClone(preset.loops),
    },
  };
};

const windowOf = (element: Element, preset: AnimationPreset, options: ApplyOptions): Window => {
  const duration = options.duration ?? preset.duration;
  if (options.start !== undefined) return { start: options.start, duration };
  if (preset.phase !== PRESET_PHASE.out) return { start: 0, duration };
  if (element.duration === undefined)
    throw new Error(
      `"${element.name}" has no duration of its own: give the frame where the out animation starts`,
    );
  return { start: Math.max(0, element.duration - 1 - duration), duration };
};

const applyPreset = (element: Element, preset: AnimationPreset, options: ApplyOptions): Element => {
  const catalogue = options.catalogue ?? PLATFORM_CATALOGUE;
  const window = windowOf(element, preset, options);
  switch (preset.unit) {
    case PRESET_UNIT.element:
      return onElement(element, preset, window, catalogue);
    case PRESET_UNIT.children:
      return onChildren(element, preset, window, catalogue);
    case PRESET_UNIT.word:
    case PRESET_UNIT.line:
    case PRESET_UNIT.letter:
      return onTextUnits(element, preset, preset.unit, window);
  }
};

const eased = (tracks: KeyframeTracks, curve: EasingCurve, property: string | undefined) =>
  Object.fromEntries(
    Object.entries(tracks).map(([name, keys]) => {
      if (property !== undefined && name !== property) return [name, keys];
      return [name, keys.map((key) => ({ ...key, easing: structuredClone(curve) }))];
    }),
  );

const applyEasing = (
  element: Element,
  curve: EasingCurve,
  property: string | undefined,
): Element => ({
  ...element,
  keyframes: element.keyframes && eased(element.keyframes, curve, property),
  units: element.units && {
    ...element.units,
    keyframes: eased(element.units.keyframes, curve, property),
  },
});

const numberProp = (element: Element, name: string) => {
  const value = element.props[name];
  return typeof value === "number" ? value : undefined;
};

const ICON_BOX_CORNER: [number, number] = [0, 0];
const PATH_DECIMALS = 4;

const applyIcon = (element: Element, icon: StyleAssetOf<"icon">["data"]): Element => {
  needs(element, PRIMITIVE.shape, "an icon");
  const width = numberProp(element, "width") ?? icon.width;
  const height = numberProp(element, "height") ?? icon.height;
  const sx = width / icon.width;
  const sy = height / icon.height;
  const scaled = transformPath(icon.path, { origin: ICON_BOX_CORNER, scale: [sx, sy] });
  const path = pathToString(scaled, PATH_DECIMALS);
  return { ...element, geometry: GEOMETRY.path, props: { ...element.props, path } };
};

const applyTextEffect = (element: Element, effect: TextEffectData): Element => {
  needs(element, PRIMITIVE.text, "a text effect");
  const props = { ...element.props, ...structuredClone(effect.props) };
  return { ...element, props: { ...props, layers: structuredClone(effect.layers) } };
};

/** Copies a style asset into an element and returns the new element; the element and the asset stay as they were. */
export const applyStyleAsset = (
  element: Element,
  asset: StyleAsset,
  options: ApplyOptions = {},
): Element => {
  const copy = structuredClone(element);
  switch (asset.kind) {
    case STYLE_ASSET_KIND.animation_preset:
      return applyPreset(copy, asset.data, options);
    case STYLE_ASSET_KIND.text_effect:
      return applyTextEffect(copy, asset.data);
    case STYLE_ASSET_KIND.easing:
      return applyEasing(copy, asset.data, options.property);
    case STYLE_ASSET_KIND.icon:
      return applyIcon(copy, asset.data);
    case STYLE_ASSET_KIND.font:
      needs(copy, PRIMITIVE.text, "a font");
      return { ...copy, props: { ...copy.props, font: asset.data.family } };
    case STYLE_ASSET_KIND.theme:
      throw new Error(
        `"${asset.name}" is a theme, which belongs to the whole video: apply it to the video's theme`,
      );
  }
};

/** A copy of the video's theme with the asset's tokens written over it. */
export const applyThemeAsset = (
  theme: Record<string, string> | undefined,
  asset: StyleAssetOf<"theme">,
): Record<string, string> => ({ ...theme, ...structuredClone(asset.data.tokens) });
