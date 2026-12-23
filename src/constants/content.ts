export const STYLE_ASSET_KINDS = [
  "animation_preset",
  "text_effect",
  "easing",
  "theme",
  "icon",
  "font",
] as const;
export type StyleAssetKind = (typeof STYLE_ASSET_KINDS)[number];
