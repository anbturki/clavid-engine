/** The visible part of one stroke, as fractions of that stroke's own length. */
export type StrokeTrim = { start: number; end: number };

const ABSOLUTE_MOVE = /(?=M)/;
const RELATIVE_MOVE = /m/;

/** The separate strokes of an outline. A later relative move depends on where the stroke before it ended, so such an outline stays whole. */
export const splitStrokes = (outline: string): string[] => {
  const strokes = outline.split(ABSOLUTE_MOVE).filter((part) => part.trim() !== "");
  if (strokes.length < 2 || strokes.slice(1).some((part) => RELATIVE_MOVE.test(part[0] ?? "")))
    return [outline];
  return strokes;
};

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Maps one range over all strokes, as fractions of their total length, onto each stroke in turn; unmeasured strokes count as equally long. */
export const strokeTrims = (
  lengths: readonly number[],
  start: number,
  end: number,
): StrokeTrim[] => {
  const measured = lengths.every((length) => length > 0);
  const sizes = measured ? lengths : lengths.map(() => 1);
  const total = sizes.reduce((sum, length) => sum + length, 0);
  let before = 0;
  return sizes.map((length) => {
    const from = before / total;
    const share = length / total;
    before += length;
    const visibleFrom = clamp((start - from) / share);
    const visibleTo = clamp((end - from) / share);
    return visibleTo <= visibleFrom ? { start: 0, end: 0 } : { start: visibleFrom, end: visibleTo };
  });
};

const SVG_NS = "http://www.w3.org/2000/svg";
let ruler: SVGPathElement | undefined;

/** A stroke's drawn length in pixels, from a hidden path the browser lays out; 0 where nothing can measure. */
export const strokeLength = (stroke: string): number => {
  if (typeof document === "undefined") return 0;
  if (!ruler) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;visibility:hidden";
    ruler = document.createElementNS(SVG_NS, "path");
    svg.appendChild(ruler);
    document.body.appendChild(svg);
  }
  ruler.setAttribute("d", stroke);
  return typeof ruler.getTotalLength === "function" ? ruler.getTotalLength() : 0;
};
