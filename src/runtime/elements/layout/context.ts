import { createContext, useContext } from "react";
import { LAYOUT_MODE, type LayoutMode, type Point } from "../../../timeline";
import type { Size } from "../geometries";

/**
 * How a parent places its children: `mode` none keeps each where its x and y say.
 * `size` is the room inside the parent, `fillMain` each fill child's share along a row or column,
 * and `origin` the parent's top left on the canvas, which pins measure from.
 */
export type ParentLayout = { mode: LayoutMode; size: Size; fillMain: number; origin: Point };

export const rootLayout = (size: Size, origin: Point): ParentLayout => ({
  mode: LAYOUT_MODE.none,
  size,
  fillMain: 0,
  origin,
});

export const ParentLayoutContext = createContext<ParentLayout>(
  rootLayout({ width: 0, height: 0 }, { x: 0, y: 0 }),
);
export const useParentLayout = () => useContext(ParentLayoutContext);
