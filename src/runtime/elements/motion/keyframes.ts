import type { Interpolation } from "../../../elements";
import {
  type EasingLibrary,
  type ElementKeyframe,
  LOOP_MODE,
  type LoopMode,
} from "../../../timeline";
import { easingFn } from "./easing";
import { blend } from "./interpolators";

export type TrackOptions = {
  interpolation: Interpolation;
  loop: LoopMode | undefined;
  easings: EasingLibrary;
  /** Turns a stored value (a theme token) into the value that blends. */
  resolve: (value: unknown) => unknown;
};

const positiveModulo = (n: number, m: number) => ((n % m) + m) % m;

/** Where a looping track is after its last keyframe; before the first keyframe it holds, like After Effects' loopOut. */
const loopedFrame = (frame: number, first: number, last: number, loop: LoopMode | undefined) => {
  const span = last - first;
  if (frame <= last || span <= 0) return frame;
  switch (loop ?? LOOP_MODE.none) {
    case LOOP_MODE.none:
      return frame;
    case LOOP_MODE.loop:
      return first + positiveModulo(frame - first, span);
    case LOOP_MODE["ping-pong"]: {
      const cycle = Math.floor((frame - first) / span);
      const into = positiveModulo(frame - first, span);
      return cycle % 2 === 0 ? first + into : last - into;
    }
  }
};

/** A track's value at `frame` (relative to the element's start); keyframes are sorted by frame. */
export const valueAt = (
  track: readonly ElementKeyframe[],
  frame: number,
  options: TrackOptions,
) => {
  const [head] = track;
  const tail = track.at(-1);
  if (!head || !tail) return undefined;
  const at = loopedFrame(frame, head.frame, tail.frame, options.loop);
  if (at <= head.frame) return options.resolve(head.value);
  if (at >= tail.frame) return options.resolve(tail.value);
  const next = track.findIndex((key) => key.frame > at);
  const from = track[next - 1] ?? head;
  const to = track[next] ?? tail;
  const progress = (at - from.frame) / (to.frame - from.frame);
  const eased = easingFn(from.easing, options.easings)(progress);
  return blend(
    options.interpolation,
    options.resolve(from.value),
    options.resolve(to.value),
    eased,
  );
};
