import type { Clip, Keyframe, Timeline } from "./schema";

export const clipEnd = (clip: Pick<Clip, "start" | "duration">) => clip.start + clip.duration;

/** A clip shows on frames [start, start + duration). */
export const isActive = (clip: Pick<Clip, "start" | "duration">, frame: number) =>
  frame >= clip.start && frame < clipEnd(clip);

export const secondsToFrames = (seconds: number, fps: number) => Math.round(seconds * fps);
export const framesToSeconds = (frames: number, fps: number) => frames / fps;

export const durationSeconds = (timeline: Pick<Timeline, "durationInFrames" | "fps">) =>
  timeline.durationInFrames / timeline.fps;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export type Easing = NonNullable<Keyframe["easing"]>;
export const DEFAULT_EASING: Easing = "inOut";

const EASE: Record<Easing, (t: number) => number> = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
};

/** Value of a keyframed property at a clip-local frame; holds the first/last value outside the keys. */
export const valueAt = (keys: readonly Keyframe[], frame: number): number => {
  const sorted = [...keys].sort((a, b) => a.frame - b.frame);
  if (frame <= sorted[0].frame) return sorted[0].value;
  const last = sorted[sorted.length - 1];
  if (frame >= last.frame) return last.value;
  const nextIndex = sorted.findIndex((k) => k.frame > frame);
  const from = sorted[nextIndex - 1];
  const to = sorted[nextIndex];
  const t = clamp01((frame - from.frame) / (to.frame - from.frame));
  return from.value + (to.value - from.value) * EASE[to.easing ?? DEFAULT_EASING](t);
};
