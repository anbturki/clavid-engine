import type { Settings } from "../settings";

export type Size = { width: number; height: number };

/** SVG path data in the element's pixel box: `outline` takes the stroke, `area` the fill (none for an open line). */
export type Outline = { outline: string; area?: string };

export type GeometryAdapter = (size: Size, settings: Settings) => Outline;

export const n = (value: number) => Number(value.toFixed(3));
