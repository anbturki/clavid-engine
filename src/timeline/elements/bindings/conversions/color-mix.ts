import { z } from "zod";
import { isColor, parseColor } from "../../../../elements";
import { DATA_TYPE } from "../data-types";
import { type ConversionAdapter, onNumber } from "./port";

const color = z.string().refine(isColor, 'must be a colour like "#1D4ED8"');
const config = z.strictObject({ from: color, to: color });

const CHANNEL_MAX = 255;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const channel = (a: number, b: number, t: number) =>
  Math.round(Math.min(CHANNEL_MAX, Math.max(0, mix(a, b, t))));

/** 0 gives `from`, 1 gives `to`, between them a blend per sRGB channel. */
export const colorMix: ConversionAdapter<z.infer<typeof config>> = {
  config,
  example: '{ "colorMix": { "from": "#22C55E", "to": "#EF4444" } }',
  accepts: [DATA_TYPE.number],
  output: () => DATA_TYPE.color,
  apply: onNumber(({ from, to }, n) => {
    const t = Math.min(1, Math.max(0, n));
    const [r1, g1, b1, a1] = parseColor(from);
    const [r2, g2, b2, a2] = parseColor(to);
    const alpha = Number(mix(a1, a2, t).toFixed(4));
    return `rgba(${channel(r1, r2, t)}, ${channel(g1, g2, t)}, ${channel(b1, b2, t)}, ${alpha})`;
  }),
};
