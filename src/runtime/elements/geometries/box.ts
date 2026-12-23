import { numberOf } from "../settings";
import { type GeometryAdapter, n } from "./port";

/** Starts at the top middle and runs clockwise, so drawing it on begins at the top. */
export const box: GeometryAdapter = ({ width: w, height: h }, settings) => {
  const r = Math.max(0, Math.min(numberOf(settings, "corner-radius") ?? 0, w / 2, h / 2));
  const arc = (x: number, y: number) => (r > 0 ? `A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y)}` : "");
  const d = [
    `M${n(w / 2)} 0`,
    `L${n(w - r)} 0`,
    arc(w, r),
    `L${n(w)} ${n(h - r)}`,
    arc(w - r, h),
    `L${n(r)} ${n(h)}`,
    arc(0, h - r),
    `L0 ${n(r)}`,
    arc(r, 0),
    "Z",
  ]
    .filter(Boolean)
    .join(" ");
  return { outline: d };
};
