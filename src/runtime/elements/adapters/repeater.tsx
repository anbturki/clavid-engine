import { Fragment } from "react";
import type { PrimitiveAdapter } from "../port";
import { copiesOf } from "../repeat";

/**
 * Draws its children once per copy. In a row or column the copies join the parent's flow;
 * elsewhere each copy moves one step further.
 */
export const Repeater: PrimitiveAdapter = ({ element, settings, style, flowing, renderCopy }) => {
  const copies = copiesOf(settings);
  // Each copy sits in its own box; it has to pass 3D through or the copies' tilt and depth go flat.
  const in3d = style.perspective !== undefined || style.transformStyle === "preserve-3d";
  if (flowing)
    return (
      <div data-element={element.id} style={{ display: "contents" }}>
        {copies.map((copy) => (
          <Fragment key={copy.index}>{renderCopy(copy)}</Fragment>
        ))}
      </div>
    );
  return (
    <div data-element={element.id} style={style}>
      {copies.map((copy) => (
        <div
          key={copy.index}
          data-copy={copy.index}
          style={{
            position: "absolute",
            inset: 0,
            translate: `${copy.offset.x}px ${copy.offset.y}px`,
            transformStyle: in3d ? "preserve-3d" : undefined,
          }}
        >
          {renderCopy(copy)}
        </div>
      ))}
    </div>
  );
};
