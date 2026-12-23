import type React from "react";
import { useId, useMemo } from "react";
import { GEOMETRY, GRADIENT_KIND, type Gradient, isGradient, SURFACE } from "../../../timeline";
import { styleOf } from "../css";
import { GEOMETRY_ADAPTERS, type Outline, type Size } from "../geometries";
import type { PrimitiveAdapter } from "../port";
import { numberOf, paintOf, type Settings } from "../settings";
import { type StrokeTrim, splitStrokes, strokeLength, strokeTrims } from "../trim";

const DEFAULT_ANGLE = 180;
const NO_OUTLINE: Outline = { outline: "", area: "" };

/**
 * Spans the outline's own bounds by default. With `box`, it spans the element's box instead: a straight line's bounds
 * have no height, and SVG paints nothing with a gradient sized to an empty box.
 */
const GradientDef: React.FC<{ id: string; gradient: Gradient; box?: Size }> = ({
  id,
  gradient,
  box,
}) => {
  const w = box?.width ?? 1;
  const h = box?.height ?? 1;
  const units = box ? "userSpaceOnUse" : "objectBoundingBox";
  const stops = gradient.stops.map((s, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: stops have no identity beyond their order
    <stop key={i} offset={s.at} stopColor={s.color} />
  ));
  if (gradient.gradient === GRADIENT_KIND.radial)
    return (
      <radialGradient
        id={id}
        gradientUnits={units}
        cx={0.5 * w}
        cy={0.5 * h}
        r={0.5 * Math.max(w, h)}
      >
        {stops}
      </radialGradient>
    );
  const radians = ((gradient.angle ?? DEFAULT_ANGLE) * Math.PI) / 180;
  const dx = Math.sin(radians) / 2;
  const dy = -Math.cos(radians) / 2;
  return (
    <linearGradient
      id={id}
      gradientUnits={units}
      x1={(0.5 - dx) * w}
      y1={(0.5 - dy) * h}
      x2={(0.5 + dx) * w}
      y2={(0.5 + dy) * h}
    >
      {stops}
    </linearGradient>
  );
};

const pick = (style: Record<string, string>, prefix: string): Record<string, string> =>
  Object.fromEntries(Object.entries(style).filter(([key]) => key.startsWith(prefix)));

/** Draw-on: the part of the outline from `start` to `end`, 0 to 1 along all its strokes in order. */
const trimOf = (settings: Settings) => {
  const start = numberOf(settings, "trim-start") ?? 0;
  const end = numberOf(settings, "trim-end") ?? 1;
  if (start <= 0 && end >= 1) return undefined;
  return { start, end };
};

/** With each stroke measured as length 1, one dash from `start` to `end` shows that part of it. */
const dashFor = ({ start, end }: StrokeTrim) => ({
  strokeDasharray: `${Math.max(0, end - start)} 2`,
  strokeDashoffset: String(-start),
});

export const Shape: PrimitiveAdapter = ({ element, settings, size, style }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const shape = element.geometry ? GEOMETRY_ADAPTERS[element.geometry](size, settings) : NO_OUTLINE;
  const svg = styleOf(settings, SURFACE.svg);
  const fill = paintOf(settings, "fill");
  const stroke = paintOf(settings, "stroke");
  const fillId = `${uid}-fill`;
  const strokeId = `${uid}-stroke`;
  const strokeWidth = numberOf(settings, "stroke-width") ?? 0;
  const box = element.geometry === GEOMETRY.line ? size : undefined;
  const trim = trimOf(settings);
  const strokes = useMemo(() => {
    const parts = splitStrokes(shape.outline);
    return { parts, lengths: parts.length > 1 ? parts.map(strokeLength) : [1] };
  }, [shape.outline]);
  const pieces = trim ? strokeTrims(strokes.lengths, trim.start, trim.end) : [];
  const area = shape.area ?? shape.outline;
  const fillStyle: Record<string, string> = { ...pick(svg, "fill"), stroke: "none" };
  if (isGradient(fill)) fillStyle.fill = `url(#${fillId})`;
  const strokeStyle: Record<string, string> = { ...pick(svg, "stroke"), fill: "none" };
  if (isGradient(stroke)) strokeStyle.stroke = `url(#${strokeId})`;
  return (
    <div data-element={element.id} style={style}>
      <svg
        width={size.width}
        height={size.height}
        viewBox={`0 0 ${size.width} ${size.height}`}
        style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}
        aria-hidden="true"
      >
        <defs>
          {isGradient(fill) && <GradientDef id={fillId} gradient={fill} box={box} />}
          {isGradient(stroke) && <GradientDef id={strokeId} gradient={stroke} box={box} />}
        </defs>
        {area !== "" && <path d={area} style={fillStyle} />}
        {strokeWidth > 0 && shape.outline !== "" && !trim && (
          <path d={shape.outline} style={strokeStyle} />
        )}
        {strokeWidth > 0 &&
          trim &&
          strokes.parts.map((part, i) => {
            const piece = pieces[i];
            if (!piece || piece.end <= piece.start) return null;
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: strokes are ordered parts of one outline
              <path key={i} d={part} style={{ ...strokeStyle, ...dashFor(piece) }} pathLength={1} />
            );
          })}
      </svg>
    </div>
  );
};
