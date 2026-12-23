import type React from "react";
import type { Element, Point } from "../../timeline";
import type { Size } from "./geometries";
import type { Settings } from "./settings";

/** One copy of a repeater: its place, its item, how many frames it starts late, and how far it moves. */
export type Copy = { index: number; item: unknown; delay: number; offset: Point };

/**
 * What an adapter gets: the element, its settings at this frame, its own frame, its pixel size, its positioned box style,
 * its already rendered children, and for a repeater a way to draw its children as one copy.
 * `flowing` says the parent lays it out in a row or column.
 */
export type ElementView = {
  element: Element;
  frame: number;
  settings: Settings;
  size: Size;
  style: React.CSSProperties;
  children?: React.ReactNode;
  flowing: boolean;
  renderCopy: (copy: Copy) => React.ReactNode;
};

/** Draws one primitive. One adapter per entry of PRIMITIVES. */
export type PrimitiveAdapter = React.FC<ElementView>;
