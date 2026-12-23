import { isPoint } from "../../../timeline";
import { listOf } from "../settings";
import { type GeometryAdapter, n } from "./port";

/** Points are fractions of the box, joined in order; a line has no area to fill. */
export const line: GeometryAdapter = ({ width, height }, settings) => {
  const points = listOf(settings, "points").filter(isPoint);
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${n(p.x * width)} ${n(p.y * height)}`);
  return { outline: d.join(" "), area: "" };
};
