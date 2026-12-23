/** How a group places its children: where each one says (`none`), or one after another in a row or a column. */
export const LAYOUT_MODES = ["none", "row", "column"] as const;
export type LayoutMode = (typeof LAYOUT_MODES)[number];
export const LAYOUT_MODE: { readonly [K in LayoutMode]: K } = {
  none: "none",
  row: "row",
  column: "column",
};

/** Where a laid out row puts its children along it. */
export const JUSTIFY_MODES = [
  "flex-start",
  "center",
  "flex-end",
  "space-between",
  "space-around",
  "space-evenly",
] as const;

/** Where a laid out row puts its children across it. */
export const ALIGN_MODES = ["flex-start", "center", "flex-end", "stretch"] as const;

export const WRAP_MODES = ["nowrap", "wrap"] as const;

/** How a child of a row or column takes its size: its own width, its content, or a share of the room left. */
export const SIZINGS = ["fixed", "hug", "fill"] as const;
export type Sizing = (typeof SIZINGS)[number];
export const SIZING: { readonly [K in Sizing]: K } = { fixed: "fixed", hug: "hug", fill: "fill" };

/** `absolute` keeps a child of a row or column where its x and y say. */
export const PLACEMENTS = ["flow", "absolute"] as const;
export type Placement = (typeof PLACEMENTS)[number];
export const PLACEMENT: { readonly [K in Placement]: K } = { flow: "flow", absolute: "absolute" };

/** Places an element inside the safe area that platform buttons leave clear. */
export const PINS = [
  "none",
  "top-left",
  "top",
  "top-right",
  "left",
  "center",
  "right",
  "bottom-left",
  "bottom",
  "bottom-right",
] as const;
export type Pin = (typeof PINS)[number];
export const PIN: { readonly [K in Pin]: K } = {
  none: "none",
  "top-left": "top-left",
  top: "top",
  "top-right": "top-right",
  left: "left",
  center: "center",
  right: "right",
  "bottom-left": "bottom-left",
  bottom: "bottom",
  "bottom-right": "bottom-right",
};

/** `shrink` makes text smaller until it fits its box, `grow` larger until it fills it. */
export const TEXT_FITS = ["none", "shrink", "grow"] as const;
export type TextFit = (typeof TEXT_FITS)[number];
export const TEXT_FIT: { readonly [K in TextFit]: K } = {
  none: "none",
  shrink: "shrink",
  grow: "grow",
};
