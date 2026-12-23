import type React from "react";
import { type Timeline, type Transition, type VisualClip, valueAt } from "../timeline";

const edge = (transition: Transition | undefined, progress: number) =>
  transition ? Math.min(1, Math.max(0, progress / transition.duration)) : 1;

type Animated = {
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  rotation: number;
  opacity: number;
};

const animated = (clip: VisualClip, local: number, timeline: Timeline): Animated => {
  const box = clip.box ?? { x: 0, y: 0, width: timeline.width, height: timeline.height };
  const base: Animated = {
    ...box,
    scale: clip.scale ?? 1,
    rotation: clip.rotation ?? 0,
    opacity: clip.opacity ?? 1,
  };
  const keys = clip.keyframes ?? {};
  for (const property of Object.keys(base) as (keyof Animated)[]) {
    const track = keys[property];
    if (track) base[property] = valueAt(track, local);
  }
  return base;
};

/** Absolute placement, keyframed properties, and the in/out transitions of a visual clip at its local frame. */
export const clipStyle = (
  clip: VisualClip,
  local: number,
  timeline: Timeline,
): React.CSSProperties => {
  const a = animated(clip, local, timeline);
  const inT = edge(clip.transitionIn, local);
  const outT = edge(clip.transitionOut, clip.duration - local - 1);
  let opacity = a.opacity;
  let clipPath: string | undefined;
  let translateX = 0;
  let scale = a.scale;
  const apply = (transition: Transition | undefined, t: number, side: "in" | "out") => {
    if (!transition || t >= 1) return;
    if (transition.kind === "fade") opacity *= t;
    if (transition.kind === "wipe")
      clipPath =
        side === "in" ? `inset(0 ${(1 - t) * 100}% 0 0)` : `inset(0 0 0 ${(1 - t) * 100}%)`;
    if (transition.kind === "slide") translateX += (side === "in" ? 1 : -1) * (1 - t) * a.width;
    if (transition.kind === "zoom") {
      scale *= 0.85 + 0.15 * t;
      opacity *= t;
    }
  };
  apply(clip.transitionIn, inT, "in");
  apply(clip.transitionOut, outT, "out");
  return {
    position: "absolute",
    left: a.x,
    top: a.y,
    width: a.width,
    height: a.height,
    opacity,
    clipPath,
    transform: `translateX(${translateX}px) rotate(${a.rotation}deg) scale(${scale})`,
    overflow: "hidden",
  };
};
