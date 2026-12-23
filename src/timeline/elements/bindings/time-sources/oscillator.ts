import { z } from "zod";
import { ofSchema, periodSchema, spanOf, type TimeSourceAdapter } from "./port";

export const WAVE_SHAPES = ["sine", "triangle", "square"] as const;
export type WaveShape = (typeof WAVE_SHAPES)[number];

const WAVES: { readonly [K in WaveShape]: (phase: number) => number } = {
  sine: (phase) => (1 - Math.cos(2 * Math.PI * phase)) / 2,
  triangle: (phase) => (phase < 0.5 ? 2 * phase : 2 - 2 * phase),
  square: (phase) => (phase < 0.5 ? 0 : 1),
};

const params = z.strictObject({
  time: z.literal("oscillator"),
  of: ofSchema,
  period: periodSchema,
  shape: z.enum(WAVE_SHAPES).default("sine"),
});

/** Swings from 0 to 1 and back once every `period` frames, starting at 0. */
export const oscillator: TimeSourceAdapter<z.infer<typeof params>> = {
  params,
  example: '{ "time": "oscillator", "period": 60, "shape": "sine" }',
  value: ({ of, period, shape }, scope) => {
    const frame = spanOf(of, scope).frame;
    const phase = (((frame % period) + period) % period) / period;
    return WAVES[shape](phase);
  },
};
