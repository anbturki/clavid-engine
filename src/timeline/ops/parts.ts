import { z } from "zod";
import { type Clip, clipSchema, type Timeline, type Track } from "../schema";
import { clipEnd } from "../time";
import type { OpResult } from "./define";
import { EditError } from "./errors";

export const allClips = (t: Timeline) => t.tracks.flatMap((track) => track.clips);

export const findClip = (t: Timeline, clipId: string): Clip => {
  const found = allClips(t).find((c) => c.id === clipId);
  if (!found) throw new EditError("not_found", `no clip "${clipId}"`);
  return found;
};

export const requireTrack = (t: Timeline, trackId: string): Track => {
  const found = t.tracks.find((track) => track.id === trackId);
  if (!found) throw new EditError("not_found", `no track "${trackId}"`);
  return found;
};

export const trackOf = (t: Timeline, clip: Clip): Track => {
  const found = t.tracks.find((track) => track.clips.includes(clip));
  if (!found) throw new EditError("not_found", `no track holds "${clip.id}"`);
  return found;
};

export const uniqueTrackId = (t: Timeline) => {
  const taken = new Set(t.tracks.map((track) => track.id));
  let n = 1;
  while (taken.has(`track${n}`)) n++;
  return `track${n}`;
};

const grown = (t: Timeline): Timeline => {
  const end = Math.max(t.durationInFrames, ...allClips(t).map(clipEnd));
  return end === t.durationInFrames ? t : { ...t, durationInFrames: end };
};

export const done = (timeline: Timeline, warnings: string[] = []): OpResult => ({
  timeline: grown(timeline),
  warnings,
});

/** Replaces one clip in place; the same timeline object comes back when the clip did not change. */
export const replaceClip = (t: Timeline, next: Clip): Timeline => {
  if (findClip(t, next.id) === next) return t;
  return {
    ...t,
    tracks: t.tracks.map((track) => ({
      ...track,
      clips: track.clips.map((c) => (c.id === next.id ? next : c)),
    })),
  };
};

export const mapTrack = (
  t: Timeline,
  trackId: string,
  change: (track: Track) => Track,
): Timeline => ({
  ...t,
  tracks: t.tracks.map((track) => (track.id === trackId ? change(track) : track)),
});

/** Tracks exist to hold clips: one that a move or removal empties goes away. */
export const withoutClip = (t: Timeline, clipId: string): Timeline => ({
  ...t,
  tracks: t.tracks.flatMap((track) => {
    const clips = track.clips.filter((c) => c.id !== clipId);
    if (clips.length === track.clips.length) return [track];
    return clips.length ? [{ ...track, clips }] : [];
  }),
});

export const appendTo = (t: Timeline, trackId: string, clip: Clip): Timeline =>
  mapTrack(t, trackId, (track) => ({ ...track, clips: [...track.clips, clip] }));

export const validClip = (candidate: unknown): Clip => {
  const checked = clipSchema.safeParse(candidate);
  if (!checked.success) throw new EditError("invalid_op", z.prettifyError(checked.error));
  return checked.data;
};

/** The next free `<base>-<n>` id; `taken` grows so one op can hand out several. */
export const nextClipId = (taken: Set<string>, base: string) => {
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  const next = `${base}-${n}`;
  taken.add(next);
  return next;
};

/** `base` when it is free, else the next free `<base>-<n>`. */
export const freeId = (taken: ReadonlySet<string>, base: string) => {
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
};

export const clipIds = (t: Timeline) => new Set(allClips(t).map((c) => c.id));

export const inside = (clip: Clip, frame: number) => clip.start < frame && frame < clipEnd(clip);
