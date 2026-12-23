import { STYLE_ASSET_KIND, type StyleAsset } from "../style-assets";
import { PLATFORM_EASING_CURVES } from "./easings";
import { PLATFORM_PRESETS } from "./presets";
import { PLATFORM_TEXT_EFFECTS } from "./text-effects";

const PLATFORM = "platform";

/** The built-in style assets. Data, like the property catalogue. */
export const PLATFORM_STYLE_ASSETS: readonly StyleAsset[] = [
  ...Object.entries(PLATFORM_EASING_CURVES).map(
    ([name, data]): StyleAsset => ({
      id: `${PLATFORM}:${STYLE_ASSET_KIND.easing}:${name}`,
      kind: STYLE_ASSET_KIND.easing,
      name,
      data,
    }),
  ),
  ...Object.entries(PLATFORM_PRESETS).map(
    ([name, data]): StyleAsset => ({
      id: `${PLATFORM}:${STYLE_ASSET_KIND.animation_preset}:${name}`,
      kind: STYLE_ASSET_KIND.animation_preset,
      name,
      data,
    }),
  ),
  ...Object.entries(PLATFORM_TEXT_EFFECTS).map(
    ([name, data]): StyleAsset => ({
      id: `${PLATFORM}:${STYLE_ASSET_KIND.text_effect}:${name}`,
      kind: STYLE_ASSET_KIND.text_effect,
      name,
      data,
    }),
  ),
];

/** The named easings keyframes may use when nothing else is given. */
export const PLATFORM_EASINGS = PLATFORM_EASING_CURVES;
