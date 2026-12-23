import { z } from "zod";

/** Whose clock a time source reads: the element's own span or the whole composition's. */
export const TIME_SPANS = ["element", "composition"] as const;
export type TimeSpan = (typeof TIME_SPANS)[number];
export const TIME_SPAN: { readonly [K in TimeSpan]: K } = {
  element: "element",
  composition: "composition",
};

export const TIME_UNITS = ["seconds", "frames"] as const;
export type TimeUnit = (typeof TIME_UNITS)[number];
export const TIME_UNIT: { readonly [K in TimeUnit]: K } = { seconds: "seconds", frames: "frames" };

export type Span = { frame: number; duration: number };
export type TimeScope = { element: Span; composition: Span; fps: number };

/** One time source: its settings (with `time` naming it) and the number it gives at a frame. */
export type TimeSourceAdapter<P> = {
  params: z.ZodType<P>;
  example: string;
  value: (params: P, scope: TimeScope) => number;
};

export const spanOf = (of: TimeSpan | undefined, scope: TimeScope) =>
  of === TIME_SPAN.composition ? scope.composition : scope.element;

export const ofSchema = z.enum(TIME_SPANS).optional();
export const unitSchema = z.enum(TIME_UNITS).optional();
export const periodSchema = z.number().int().min(1).max(1_000_000);

export const inUnit = (frames: number, unit: TimeUnit | undefined, fps: number) =>
  unit === TIME_UNIT.frames ? frames : frames / fps;
