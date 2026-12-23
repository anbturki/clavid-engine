import type { ClipOf } from "./schema";
import { valueAt } from "./time";

export type SoundingClip = ClipOf<"audio"> | ClipOf<"video">;

/**
 * A clip's gain at `seconds` into it, as the render mixes it: volume keyframes (eased like every keyframe) replace `volume`,
 * then ffmpeg's linear `afade` in and out multiply in.
 */
export const audioGainAt = (clip: SoundingClip, seconds: number, fps: number): number => {
  const keys = clip.keyframes?.volume;
  const base = keys?.length ? valueAt(keys, seconds * fps) : (clip.volume ?? 1);
  const duration = clip.duration / fps;
  const fadeIn = clip.fadeIn ?? 0;
  const fadeOut = clip.fadeOut ?? 0;
  const fadeOutStart = Math.max(0, duration - fadeOut);
  const fadingIn = fadeIn > 0 && seconds < fadeIn ? Math.max(0, seconds / fadeIn) : 1;
  const fadingOut =
    fadeOut > 0 && seconds >= fadeOutStart
      ? Math.max(0, 1 - (seconds - fadeOutStart) / fadeOut)
      : 1;
  return base * fadingIn * fadingOut;
};
