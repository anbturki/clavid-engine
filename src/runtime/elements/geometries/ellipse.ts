import { numberOf } from "../settings";
import { type GeometryAdapter, n } from "./port";

const FULL_TURN = 360;

/** Angles in degrees clockwise from the top; a partial arc strokes as an open curve and fills as a pie slice. */
export const ellipse: GeometryAdapter = ({ width, height }, settings) => {
  const rx = width / 2;
  const ry = height / 2;
  const start = numberOf(settings, "arc-start") ?? 0;
  const end = numberOf(settings, "arc-end") ?? FULL_TURN;
  const at = (degrees: number) => {
    const radians = (degrees * Math.PI) / 180;
    return `${n(rx + rx * Math.sin(radians))} ${n(ry - ry * Math.cos(radians))}`;
  };
  const span = end - start;
  if (Math.abs(span) >= FULL_TURN) {
    const half = start + FULL_TURN / 2;
    const d = `M${at(start)} A${n(rx)} ${n(ry)} 0 1 1 ${at(half)} A${n(rx)} ${n(ry)} 0 1 1 ${at(start)} Z`;
    return { outline: d };
  }
  if (span === 0) return { outline: "", area: "" };
  const large = Math.abs(span) > FULL_TURN / 2 ? 1 : 0;
  const sweep = span > 0 ? 1 : 0;
  const curve = `A${n(rx)} ${n(ry)} 0 ${large} ${sweep} ${at(end)}`;
  return {
    outline: `M${at(start)} ${curve}`,
    area: `M${n(rx)} ${n(ry)} L${at(start)} ${curve} Z`,
  };
};
