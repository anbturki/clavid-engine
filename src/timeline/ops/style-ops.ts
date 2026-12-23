import { z } from "zod";
import { replaceElement } from "../element-tree";
import { applyStyleAsset, applyThemeAsset, STYLE_ASSET_KIND, type StyleAsset } from "../elements";
import type { Timeline } from "../schema";
import { defineOp, frame, id, type OpContext } from "./define";
import { elementPath, requireComposition, requireElement, withElements } from "./element-parts";
import { EditError } from "./errors";
import { done } from "./parts";

export const STYLE_OP_NAMES = ["apply_style_asset"] as const;
export type StyleOpName = (typeof STYLE_OP_NAMES)[number];

const requireStyleAsset = (context: OpContext, styleAssetId: string): StyleAsset => {
  const asset = context.styleAssets?.get(styleAssetId);
  if (!asset)
    throw new EditError(
      "not_found",
      `no style asset "${styleAssetId}": list_style_assets shows every style asset's id`,
    );
  return asset;
};

const onTheme = (t: Timeline, asset: StyleAsset) => {
  if (asset.kind !== STYLE_ASSET_KIND.theme) return undefined;
  return done({ ...t, theme: applyThemeAsset(t.theme, asset) });
};

const input = z.strictObject({
  styleAssetId: id.describe("The style asset's id from list_style_assets"),
  clipId: id.optional().describe("The composition clip holding the element; not for a theme"),
  elementId: id.optional().describe("The element to style; not for a theme"),
  start: frame
    .optional()
    .describe("Animation preset: the frame, relative to the element's start, where it begins"),
  duration: frame.min(1).optional().describe("Animation preset: how many frames it lasts"),
  property: z
    .string()
    .min(1)
    .optional()
    .describe("Easing: the one setting whose keyframes take it; every keyframe when left out"),
});

export const STYLE_OPS = {
  apply_style_asset: defineOp({
    title:
      "Copy a style asset into an element (animation preset, text effect, easing, icon, font) or into the video's theme (theme); later changes to the asset do not change this copy",
    input,
    apply: (t, { styleAssetId, clipId, elementId, ...options }, context) => {
      const asset = requireStyleAsset(context, styleAssetId);
      const themed = onTheme(t, asset);
      if (themed) return themed;
      if (clipId === undefined || elementId === undefined)
        throw new EditError(
          "invalid_op",
          `"${asset.name}" styles one element: give clipId and elementId`,
        );
      const clip = requireComposition(t, clipId);
      const current = requireElement(clip, elementId).element;
      const path = elementPath(t, clip, elementId);
      try {
        const next = applyStyleAsset(current, asset, options);
        return withElements(t, clip, replaceElement(clip.elements, next), context);
      } catch (error) {
        if (error instanceof EditError || !(error instanceof Error)) throw error;
        throw new EditError("invalid_op", `${path}: ${error.message}`, undefined, [
          { path, message: error.message },
        ]);
      }
    },
  }),
};
