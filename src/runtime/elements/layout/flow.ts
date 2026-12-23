import type React from "react";
import {
  ALIGN_MODES,
  JUSTIFY_MODES,
  LAYOUT_MODE,
  LAYOUT_MODES,
  type LayoutMode,
  PIN,
  PINS,
  PLACEMENT,
  PLACEMENTS,
  type Point,
  SIZING,
  SIZINGS,
  type Sizing,
  type Target,
  WRAP_MODES,
} from "../../../timeline";
import type { Size } from "../geometries";
import { numberOf, type Settings, textOf } from "../settings";
import type { ParentLayout } from "./context";
import { pinnedAt, type SafeBox } from "./pin";

const choiceOf = <T extends string>(
  settings: Settings,
  target: Target,
  options: readonly T[],
): T | undefined => {
  const value = textOf(settings, target);
  return options.find((option) => option === value);
};

const sizingOf = (settings: Settings, target: Target): Sizing =>
  choiceOf(settings, target, SIZINGS) ?? SIZING.fixed;

export const layoutModeOf = (settings: Settings): LayoutMode =>
  choiceOf(settings, "layout", LAYOUT_MODES) ?? LAYOUT_MODE.none;

type Axis = keyof Size;
const AXES = ["width", "height"] as const satisfies readonly Axis[];

/** How a child asks to be sized on each side: its own length, and fixed, hug or fill. */
export type SizeRequest = {
  length: Readonly<Record<Axis, number | undefined>>;
  sizing: Readonly<Record<Axis, Sizing>>;
};

export const sizeRequestOf = (settings: Settings): SizeRequest => ({
  length: { width: numberOf(settings, "width"), height: numberOf(settings, "height") },
  sizing: {
    width: sizingOf(settings, "width-sizing"),
    height: sizingOf(settings, "height-sizing"),
  },
});

export const isAbsolute = (settings: Settings) =>
  choiceOf(settings, "placement", PLACEMENTS) === PLACEMENT.absolute;

export const inFlow = (settings: Settings, parent: ParentLayout) =>
  parent.mode !== LAYOUT_MODE.none && !isAbsolute(settings);

const [WIDTH, HEIGHT] = AXES;
const mainAxis = (mode: LayoutMode): Axis => (mode === LAYOUT_MODE.column ? HEIGHT : WIDTH);

/**
 * Each fill child's share along a row or column: the room left after the fixed children and the gaps.
 * A hug child counts as nothing here, since its size comes from its content.
 */
export const fillShare = (
  requests: readonly SizeRequest[],
  mode: LayoutMode,
  room: Size,
  gap: number,
) => {
  const main = mainAxis(mode);
  const fixed = requests
    .filter((r) => r.sizing[main] === SIZING.fixed)
    .reduce((sum, r) => sum + (r.length[main] ?? room[main]), 0);
  const fills = requests.filter((r) => r.sizing[main] === SIZING.fill).length;
  const gaps = gap * Math.max(0, requests.length - 1);
  return fills ? Math.max(0, (room[main] - fixed - gaps) / fills) : 0;
};

/** One side's size in a row or column; undefined means the content decides. */
const flowLength = (sizing: Sizing, own: number | undefined, room: number, fill: number) => {
  switch (sizing) {
    case SIZING.fixed:
      return own ?? room;
    case SIZING.fill:
      return fill;
    case SIZING.hug:
      return undefined;
  }
};

const FIT_CONTENT = "fit-content";
const cssLength = (length: number | undefined) => length ?? FIT_CONTENT;

/** Where an element goes and how big it is: `style` first, `after` over the element's own CSS. */
export type Placed = {
  style: React.CSSProperties;
  after: React.CSSProperties;
  size: Size;
  origin: Point;
};

const BOX: React.CSSProperties = { position: "absolute", left: 0, top: 0, boxSizing: "border-box" };

const placeInFlow = (request: SizeRequest, parent: ParentLayout): Placed => {
  const main = mainAxis(parent.mode);
  const room = parent.size;
  const lengthOn = (axis: Axis) => {
    const fill = axis === main ? parent.fillMain : room[axis];
    return flowLength(request.sizing[axis], request.length[axis], room[axis], fill);
  };
  const width = lengthOn(WIDTH);
  const height = lengthOn(HEIGHT);
  // A hug side wins over the element's own width or height, which its CSS would otherwise apply.
  const after: React.CSSProperties = {};
  if (request.sizing.width === SIZING.hug) after.width = FIT_CONTENT;
  if (request.sizing.height === SIZING.hug) after.height = FIT_CONTENT;
  return {
    style: {
      position: "relative",
      boxSizing: "border-box",
      width: cssLength(width),
      height: cssLength(height),
    },
    after,
    size: { width: width ?? room.width, height: height ?? room.height },
    origin: parent.origin,
  };
};

const freeLength = (request: SizeRequest, axis: Axis, room: Size) =>
  request.sizing[axis] === SIZING.fill ? room[axis] : (request.length[axis] ?? room[axis]);

const freeCss = (request: SizeRequest, axis: Axis, length: number) =>
  request.sizing[axis] === SIZING.hug ? FIT_CONTENT : length;

const placeFree = (
  settings: Settings,
  request: SizeRequest,
  parent: ParentLayout,
  safe: SafeBox,
): Placed => {
  const size = {
    width: freeLength(request, WIDTH, parent.size),
    height: freeLength(request, HEIGHT, parent.size),
  };
  const nudge = { x: numberOf(settings, "left") ?? 0, y: numberOf(settings, "top") ?? 0 };
  const pin = choiceOf(settings, "safe-pin", PINS) ?? PIN.none;
  const at = pin === PIN.none ? nudge : pinnedAt(pin, size, safe, parent.origin, nudge);
  return {
    style: {
      ...BOX,
      width: freeCss(request, WIDTH, size.width),
      height: freeCss(request, HEIGHT, size.height),
    },
    after: pin === PIN.none ? {} : { left: at.x, top: at.y },
    size,
    origin: { x: parent.origin.x + at.x, y: parent.origin.y + at.y },
  };
};

/** Places an element in its parent: in the flow of a row or column, or where its x and y (or its pin) say. */
export const placeElement = (settings: Settings, parent: ParentLayout, safe: SafeBox): Placed => {
  const request = sizeRequestOf(settings);
  if (inFlow(settings, parent)) return placeInFlow(request, parent);
  return placeFree(settings, request, parent, safe);
};

/** The CSS that makes a group a row or column; nothing when it keeps children where they say. */
export const containerStyle = (settings: Settings): React.CSSProperties => {
  const mode = layoutModeOf(settings);
  if (mode === LAYOUT_MODE.none) return {};
  return {
    display: "flex",
    flexDirection: mode,
    gap: numberOf(settings, "layout-gap") ?? 0,
    padding: numberOf(settings, "layout-padding") ?? 0,
    justifyContent: choiceOf(settings, "layout-justify", JUSTIFY_MODES),
    alignItems: choiceOf(settings, "layout-align", ALIGN_MODES),
    flexWrap: choiceOf(settings, "layout-wrap", WRAP_MODES),
  };
};

/** How a group places its children, given what each active child asks for. */
export const childLayout = (
  settings: Settings,
  placed: Placed,
  requests: readonly SizeRequest[],
): ParentLayout => {
  const mode = layoutModeOf(settings);
  if (mode === LAYOUT_MODE.none)
    return { mode, size: placed.size, fillMain: 0, origin: placed.origin };
  const padding = numberOf(settings, "layout-padding") ?? 0;
  const gap = numberOf(settings, "layout-gap") ?? 0;
  const size = {
    width: Math.max(0, placed.size.width - 2 * padding),
    height: Math.max(0, placed.size.height - 2 * padding),
  };
  return {
    mode,
    size,
    fillMain: fillShare(requests, mode, size, gap),
    origin: { x: placed.origin.x + padding, y: placed.origin.y + padding },
  };
};
