import { numberOf } from "../settings";
import { type GeometryAdapter, n } from "./port";

const MIN_SIDES = 3;

/** Points start at the top; an inner size below 1 puts a point between every corner, which makes a star. */
export const polygon: GeometryAdapter = ({ width, height }, settings) => {
  const sides = Math.max(MIN_SIDES, Math.round(numberOf(settings, "sides") ?? 5));
  const inner = numberOf(settings, "inner-radius") ?? 1;
  const star = inner < 1;
  const count = star ? sides * 2 : sides;
  const points = Array.from({ length: count }, (_, i) => {
    const radius = star && i % 2 === 1 ? inner : 1;
    const angle = (i / count) * 2 * Math.PI;
    const x = width / 2 + (width / 2) * radius * Math.sin(angle);
    const y = height / 2 - (height / 2) * radius * Math.cos(angle);
    return `${n(x)} ${n(y)}`;
  });
  return { outline: `M${points.join(" L")} Z` };
};
