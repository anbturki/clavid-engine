import { CLIP_KIND, type Clip, type ClipOf, type Cue, type Keyframe } from "./schema";
import { clipEnd, valueAt } from "./time";

type KeyframeMap<K extends string> = Partial<Record<K, Keyframe[]>>;

/** Keys stay on the content they were set on; keys cut off the front collapse into one key holding the value at the new edge. */
const shiftKeys = (keys: readonly Keyframe[], delta: number): Keyframe[] => {
  const kept = keys.filter((k) => k.frame >= delta).map((k) => ({ ...k, frame: k.frame - delta }));
  if (kept[0]?.frame === 0 || kept.length === keys.length) return kept;
  return [{ frame: 0, value: valueAt(keys, delta) }, ...kept];
};

const shiftKeyframes = <K extends string>(
  keyframes: KeyframeMap<K> | undefined,
  delta: number,
): KeyframeMap<K> | undefined => {
  if (!keyframes) return undefined;
  const entries = Object.entries<Keyframe[] | undefined>(keyframes).map(([name, keys]) => [
    name,
    keys && shiftKeys(keys, delta),
  ]);
  return Object.fromEntries(entries) as KeyframeMap<K>;
};

const shiftCues = (cues: readonly Cue[] | undefined, seconds: number): Cue[] | undefined =>
  cues
    ?.filter((c) => c.end > seconds)
    .map((c) => ({ ...c, start: Math.max(0, c.start - seconds), end: c.end - seconds }));

const skipInto = (
  clip: ClipOf<typeof CLIP_KIND.video | typeof CLIP_KIND.audio>,
  frames: number,
  fps: number,
) => Math.max(0, (clip.trimStart ?? 0) + (frames * (clip.playbackRate ?? 1)) / fps);

/** How far left the edge may go before the clip runs out of content. */
const earliestStart = (clip: Clip, fps: number) => {
  switch (clip.kind) {
    case CLIP_KIND.video:
    case CLIP_KIND.audio:
      return (
        clip.start - Math.floor(((clip.trimStart ?? 0) * fps) / (clip.playbackRate ?? 1) + 1e-9)
      );
    default:
      return 0;
  }
};

/**
 * Moves a clip's left edge to `start` while its right edge stays put and its content stays anchored:
 * media skips further into its source, keyframes and cues keep their place.
 */
export const trimClipStart = (clip: Clip, start: number, fps: number): Clip => {
  const end = clipEnd(clip);
  const edge = Math.min(end - 1, Math.max(0, earliestStart(clip, fps), Math.round(start)));
  const delta = edge - clip.start;
  if (delta === 0) return clip;
  const placed = { start: edge, duration: end - edge };
  switch (clip.kind) {
    case CLIP_KIND.video:
      return {
        ...clip,
        ...placed,
        trimStart: skipInto(clip, delta, fps),
        keyframes: shiftKeyframes(clip.keyframes, delta),
      };
    case CLIP_KIND.audio:
      return {
        ...clip,
        ...placed,
        trimStart: skipInto(clip, delta, fps),
        keyframes: shiftKeyframes(clip.keyframes, delta),
      };
    case CLIP_KIND.subtitle:
      return {
        ...clip,
        ...placed,
        cues: shiftCues(clip.cues, delta / fps),
        keyframes: shiftKeyframes(clip.keyframes, delta),
      };
    default:
      return { ...clip, ...placed, keyframes: shiftKeyframes(clip.keyframes, delta) };
  }
};

const LEADING_EDGE = ["transitionIn", "fadeIn"] as const;
const TRAILING_EDGE = ["transitionOut", "fadeOut"] as const;

const without = <C extends Clip>(clip: C, fields: readonly string[]): C => {
  const copy: Record<string, unknown> = { ...clip };
  for (const field of fields) delete copy[field];
  return copy as C;
};

/** Two clips that together play exactly what `clip` played; `frame` must fall strictly inside it. Fades and transitions stay on their own edge. */
export const splitClip = (
  clip: Clip,
  frame: number,
  fps: number,
  rightId: string,
): [Clip, Clip] => {
  const left = without({ ...clip, duration: frame - clip.start }, TRAILING_EDGE);
  const right = without({ ...trimClipStart(clip, frame, fps), id: rightId }, LEADING_EDGE);
  return [left, right];
};
