import { z } from "zod";
import { splitClip, trimClipStart } from "../edits";
import { CLIP_KIND, type Clip, clipSchema, type Timeline, type Track } from "../schema";
import { clipEnd } from "../time";
import { defineOp, frame, id } from "./define";
import { EditError } from "./errors";
import {
  clipIds,
  done,
  findClip,
  inside,
  mapTrack,
  nextClipId,
  replaceClip,
  requireTrack,
  trackOf,
  withoutClip,
} from "./parts";

export const TRIM_OP_NAMES = [
  "set_track",
  "ripple_delete",
  "ripple_trim",
  "delete_range",
  "insert_clip",
  "roll_edit",
  "slip_clip",
  "slide_clip",
] as const;
export type TrimOpName = (typeof TRIM_OP_NAMES)[number];

export const EDGES = ["start", "end"] as const;
const [START] = EDGES;

const byStart = (a: Clip, b: Clip) => a.start - b.start;

/** Every pair of clips that overlaps on the track, not just neighbours: overlaps that already exist must not hide new ones. */
const overlapsOf = (track: Track) => {
  const sorted = [...track.clips].sort(byStart);
  return new Set(
    sorted.flatMap((a, i) =>
      sorted.slice(i + 1).flatMap((b) => (b.start < clipEnd(a) ? [`"${a.id}" and "${b.id}"`] : [])),
    ),
  );
};

/** Frame ranges merged where they touch or overlap, latest first, so each gap closes once. */
const mergedRanges = (clips: readonly Clip[]) =>
  [...clips]
    .sort(byStart)
    .reduce<{ start: number; end: number }[]>((ranges, clip) => {
      const last = ranges.at(-1);
      if (last && clip.start <= last.end) last.end = Math.max(last.end, clipEnd(clip));
      else ranges.push({ start: clip.start, end: clipEnd(clip) });
      return ranges;
    }, [])
    .reverse();

/** Whether a ripple on `edited` tracks moves this track: never when locked, always when edited, otherwise when sync-locked (the default). */
const ripples = (track: Track, edited: ReadonlySet<string>) =>
  !track.locked && (edited.has(track.id) || track.syncLocked !== false);

/**
 * Moves every clip that starts at or after `at` by `delta` frames on the edited tracks and every sync-locked track.
 * Clips that straddle `at` stay put; a shift that would stack clips or run before frame 0 is refused rather than cut.
 */
export const ripple = (
  t: Timeline,
  at: number,
  delta: number,
  edited: ReadonlySet<string>,
): Timeline => {
  if (delta === 0) return t;
  const tracks = t.tracks.map((track) => {
    if (!ripples(track, edited) || !track.clips.some((c) => c.start >= at)) return track;
    const moved = {
      ...track,
      clips: track.clips.map((c) => (c.start >= at ? { ...c, start: c.start + delta } : c)),
    };
    if (moved.clips.some((c) => c.start < 0))
      throw new EditError(
        "invalid_op",
        `the ripple would move clips on track "${track.id}" before frame 0`,
      );
    const before = overlapsOf(track);
    const created = [...overlapsOf(moved)].filter((pair) => !before.has(pair));
    if (created.length)
      throw new EditError(
        "invalid_op",
        `the ripple would overlap ${created[0]} on track "${track.id}"; move or trim them first`,
      );
    return moved;
  });
  return { ...t, tracks };
};

const only = (trackId: string) => new Set([trackId]);

const neighbours = (track: Track, clip: Clip) => ({
  left: track.clips.find((c) => clipEnd(c) === clip.start),
  right: track.clips.find((c) => c.start === clipEnd(clip)),
  previousEnd: Math.max(
    0,
    ...track.clips.filter((c) => c !== clip && clipEnd(c) <= clip.start).map(clipEnd),
  ),
  nextStart: Math.min(
    Infinity,
    ...track.clips.filter((c) => c !== clip && c.start >= clipEnd(clip)).map((c) => c.start),
  ),
});

/** Splits every clip on `tracks` that crosses `at`, handing the right halves fresh ids (never one in `reserved`). */
const cutAt = (
  t: Timeline,
  at: number,
  tracks: ReadonlySet<string>,
  reserved: readonly string[] = [],
): Timeline => {
  const taken = new Set([...clipIds(t), ...reserved]);
  const cut = (c: Clip) => (inside(c, at) ? splitClip(c, at, t.fps, nextClipId(taken, c.id)) : [c]);
  return {
    ...t,
    tracks: t.tracks.map((track) =>
      tracks.has(track.id) ? { ...track, clips: track.clips.flatMap(cut) } : track,
    ),
  };
};

const slipped = (clip: Clip, frames: number, fps: number): { clip: Clip; clamped: boolean } => {
  switch (clip.kind) {
    case CLIP_KIND.video:
    case CLIP_KIND.audio: {
      const wanted = (clip.trimStart ?? 0) + (frames * (clip.playbackRate ?? 1)) / fps;
      return { clip: { ...clip, trimStart: Math.max(0, wanted) }, clamped: wanted < 0 };
    }
    default:
      throw new EditError(
        "invalid_op",
        `a ${clip.kind} clip has no source to slip; only video and audio clips can`,
      );
  }
};

const slideRoom = (track: Track, clip: Clip, frames: number) => {
  const { left, right, previousEnd, nextStart } = neighbours(track, clip);
  if (frames > 0) {
    const room = right ? right.duration - 1 : nextStart - clipEnd(clip);
    if (frames > room)
      throw new EditError("invalid_op", `"${clip.id}" can slide at most ${room} frames later`);
  } else {
    const room = left ? left.duration - 1 : clip.start - previousEnd;
    if (-frames > room)
      throw new EditError("invalid_op", `"${clip.id}" can slide at most ${room} frames earlier`);
  }
  return { left, right };
};

export const TRIM_OPS = {
  set_track: defineOp({
    title:
      "Lock, sync-lock or hide a track (locked: no edit may change it; syncLocked, on by default: ripples elsewhere move it too)",
    input: z.strictObject({
      trackId: id,
      locked: z.boolean().optional(),
      syncLocked: z.boolean().optional(),
      hidden: z.boolean().optional(),
    }),
    apply: (t, { trackId, ...flags }) => {
      const track = requireTrack(t, trackId);
      const changed = Object.entries(flags).some(
        ([key, value]) => value !== undefined && track[key as keyof typeof flags] !== value,
      );
      return done(changed ? mapTrack(t, trackId, (current) => ({ ...current, ...flags })) : t);
    },
  }),
  ripple_delete: defineOp({
    title: "Remove clips and close the gaps they leave, on their track and every sync-locked track",
    input: z.strictObject({ clipIds: z.array(id).min(1) }),
    apply: (t, { clipIds: targets }) => {
      const clips = targets.map((clipId) => findClip(t, clipId));
      const edited = new Set(clips.map((clip) => trackOf(t, clip).id));
      const removed = clips.reduce((acc, clip) => withoutClip(acc, clip.id), t);
      return done(
        mergedRanges(clips).reduce(
          (acc, range) => ripple(acc, range.end, range.start - range.end, edited),
          removed,
        ),
      );
    },
  }),
  ripple_trim: defineOp({
    title:
      "Trim one edge of a clip to a timeline frame and move everything after it by the same amount (the clip keeps its start)",
    input: z.strictObject({ clipId: id, edge: z.enum(EDGES), frame }),
    apply: (t, { clipId, edge, frame: at }) => {
      const clip = findClip(t, clipId);
      const trackId = trackOf(t, clip).id;
      const oldEnd = clipEnd(clip);
      if (edge === START) {
        const trimmed = trimClipStart(clip, at, t.fps);
        const warnings =
          trimmed.start === at
            ? []
            : [
                `ripple_trim clamped "${clipId}" to frame ${trimmed.start}: no media before it or one frame must remain`,
              ];
        const kept = { ...trimmed, start: clip.start };
        return done(
          ripple(replaceClip(t, kept), oldEnd, clipEnd(kept) - oldEnd, only(trackId)),
          warnings,
        );
      }
      const end = Math.max(clip.start + 1, at);
      return done(
        ripple(
          replaceClip(t, { ...clip, duration: end - clip.start }),
          oldEnd,
          end - oldEnd,
          only(trackId),
        ),
      );
    },
  }),
  delete_range: defineOp({
    title:
      "Remove a time range from tracks (default: every unlocked track); ripple: true closes the gap (extract), false leaves it (lift)",
    input: z.strictObject({
      start: frame,
      end: frame.min(1),
      trackIds: z.array(id).min(1).optional(),
      ripple: z.boolean(),
    }),
    apply: (t, { start, end, trackIds, ripple: close }) => {
      if (end <= start)
        throw new EditError("invalid_op", `end ${end} must come after start ${start}`);
      const chosen = trackIds
        ? trackIds.map((trackId) => requireTrack(t, trackId))
        : t.tracks.filter((track) => !track.locked);
      const tracks = new Set(chosen.map((track) => track.id));
      const cut = cutAt(cutAt(t, start, tracks), end, tracks);
      const within = (c: Clip) => c.start >= start && clipEnd(c) <= end;
      const lifted = {
        ...cut,
        tracks: cut.tracks.map((track) =>
          tracks.has(track.id) ? { ...track, clips: track.clips.filter((c) => !within(c)) } : track,
        ),
      };
      return done(close ? ripple(lifted, end, start - end, tracks) : lifted);
    },
  }),
  insert_clip: defineOp({
    title:
      "Insert a clip at its start frame on a track: the clip under that frame is cut and everything after moves right",
    input: z.strictObject({ clip: clipSchema, trackId: id }),
    apply: (t, { clip, trackId }) => {
      requireTrack(t, trackId);
      if (clipIds(t).has(clip.id))
        throw new EditError("invalid_op", `a clip "${clip.id}" already exists`);
      const pushed = ripple(
        cutAt(t, clip.start, only(trackId), [clip.id]),
        clip.start,
        clip.duration,
        only(trackId),
      );
      return done(
        mapTrack(pushed, trackId, (track) => {
          const at = track.clips.findIndex((c) => c.start >= clip.start);
          const clips = [...track.clips];
          clips.splice(at === -1 ? clips.length : at, 0, clip);
          return { ...track, clips };
        }),
      );
    },
  }),
  roll_edit: defineOp({
    title:
      "Move the cut between two touching clips on one track to a timeline frame; the total length stays",
    input: z.strictObject({ leftClipId: id, rightClipId: id, frame }),
    apply: (t, { leftClipId, rightClipId, frame: at }) => {
      const left = findClip(t, leftClipId);
      const right = findClip(t, rightClipId);
      if (trackOf(t, left) !== trackOf(t, right) || clipEnd(left) !== right.start)
        throw new EditError(
          "invalid_op",
          `"${leftClipId}" must end where "${rightClipId}" starts, on the same track`,
        );
      if (at <= left.start || at >= clipEnd(right))
        throw new EditError(
          "invalid_op",
          `frame ${at} must fall inside "${leftClipId}" or "${rightClipId}"`,
        );
      const rolled = trimClipStart(right, at, t.fps);
      const warnings =
        rolled.start === at
          ? []
          : [
              `roll_edit clamped the cut to frame ${rolled.start}: "${rightClipId}" has no media before it`,
            ];
      return done(
        replaceClip(replaceClip(t, { ...left, duration: rolled.start - left.start }), rolled),
        warnings,
      );
    },
  }),
  slip_clip: defineOp({
    title:
      "Play a different part of a clip's source (frames later or earlier) without moving or resizing the clip",
    input: z.strictObject({ clipId: id, frames: z.number().int() }),
    apply: (t, { clipId, frames }) => {
      const { clip, clamped } = slipped(findClip(t, clipId), frames, t.fps);
      return done(
        replaceClip(t, clip),
        clamped ? [`slip_clip clamped "${clipId}" to the start of its source`] : [],
      );
    },
  }),
  slide_clip: defineOp({
    title:
      "Move a clip later or earlier between its neighbours, which give or take the frames; a gap is used up but not crossed",
    input: z.strictObject({ clipId: id, frames: z.number().int() }),
    apply: (t, { clipId, frames }) => {
      const clip = findClip(t, clipId);
      if (frames === 0) return done(t);
      const { left, right } = slideRoom(trackOf(t, clip), clip, frames);
      const moved = replaceClip(t, { ...clip, start: clip.start + frames });
      const withLeft = left
        ? replaceClip(moved, { ...left, duration: left.duration + frames })
        : moved;
      if (!right) return done(withLeft);
      const follower = trimClipStart(right, right.start + frames, t.fps);
      if (follower.start !== right.start + frames)
        throw new EditError(
          "invalid_op",
          `"${right.id}" has no media before its start to fill the slide`,
        );
      return done(replaceClip(withLeft, follower));
    },
  }),
};
