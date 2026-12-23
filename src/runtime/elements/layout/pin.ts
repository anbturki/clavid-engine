import { PIN, type Pin, type Point } from "../../../timeline";
import type { Size } from "../geometries";

export type SafeBox = { x: number; y: number; width: number; height: number };

const ALONG = ["start", "middle", "end"] as const;
type Along = (typeof ALONG)[number];
const [START, MIDDLE, END] = ALONG;

const SIDES: { readonly [K in Exclude<Pin, "none">]: { x: Along; y: Along } } = {
  [PIN["top-left"]]: { x: START, y: START },
  [PIN.top]: { x: MIDDLE, y: START },
  [PIN["top-right"]]: { x: END, y: START },
  [PIN.left]: { x: START, y: MIDDLE },
  [PIN.center]: { x: MIDDLE, y: MIDDLE },
  [PIN.right]: { x: END, y: MIDDLE },
  [PIN["bottom-left"]]: { x: START, y: END },
  [PIN.bottom]: { x: MIDDLE, y: END },
  [PIN["bottom-right"]]: { x: END, y: END },
};

const along = (where: Along, room: number, own: number) => {
  if (where === START) return 0;
  return where === MIDDLE ? (room - own) / 2 : room - own;
};

/** Where a pinned element's top left goes in its parent: that side or corner of the safe box, moved by x and y. */
export const pinnedAt = (
  pin: Exclude<Pin, "none">,
  own: Size,
  safe: SafeBox,
  origin: Point,
  nudge: Point,
): Point => {
  const side = SIDES[pin];
  return {
    x: safe.x - origin.x + along(side.x, safe.width, own.width) + nudge.x,
    y: safe.y - origin.y + along(side.y, safe.height, own.height) + nudge.y,
  };
};
