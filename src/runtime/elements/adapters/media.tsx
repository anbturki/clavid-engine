import type React from "react";
import { ASSET_KINDS, ASSET_TARGET } from "../../../timeline";
import { useAsset } from "../../asset";
import { Img } from "../../media";
import { OffthreadVideo } from "../../video";
import type { PrimitiveAdapter } from "../port";
import { textOf } from "../settings";

const [, VIDEO] = ASSET_KINDS;

/** A picture, or a video that follows the element's own frame, filling the element's box. */
export const Media: PrimitiveAdapter = ({ element, settings, style }) => {
  const asset = useAsset(textOf(settings, ASSET_TARGET) ?? "");
  const { objectFit, objectPosition, ...box } = style;
  const fill: React.CSSProperties = {
    display: "block",
    width: "100%",
    height: "100%",
    objectFit,
    objectPosition,
    borderRadius: "inherit",
  };
  return (
    <div data-element={element.id} style={box}>
      {asset.kind === VIDEO ? (
        <OffthreadVideo src={asset.src} style={fill} />
      ) : (
        <Img src={asset.src} style={fill} alt="" />
      )}
    </div>
  );
};
