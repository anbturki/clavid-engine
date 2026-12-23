import { z } from "zod";
import { splitClip, trimClipStart } from "../edits";
import { deepEqual } from "../patch";
import { type Clip, clipSchema, paintCssSchema, type Timeline } from "../schema";
import { clipEnd } from "../time";
import {
  defineOp,
  type EditOp,
  frame,
  id,
  NO_CONTEXT,
  type OpContext,
  type OpResult,
} from "./define";
import { ELEMENT_OP_NAMES, ELEMENT_OPS } from "./element-ops";
import { EditError } from "./errors";
import {
  allClips,
  appendTo,
  clipIds,
  done,
  findClip,
  inside,
  nextClipId,
  replaceClip,
  requireTrack,
  uniqueTrackId,
  validClip,
  withoutClip,
} from "./parts";
import { STYLE_OP_NAMES, STYLE_OPS } from "./style-ops";
import { TEMPLATE_OP_NAMES, TEMPLATE_OPS } from "./template-ops";
import { TRIM_OP_NAMES, TRIM_OPS } from "./trim-ops";

export const EDIT_OP_NAMES = [
  "add_clip",
  "remove_clip",
  "move_clip",
  "set_clip_duration",
  "trim_clip_start",
  "split_clip",
  "split_at",
  "update_clip",
  "add_track",
  "remove_track",
  "update_canvas",
  "set_asset",
  ...TRIM_OP_NAMES,
  ...ELEMENT_OP_NAMES,
  ...TEMPLATE_OP_NAMES,
  ...STYLE_OP_NAMES,
] as const;
export type EditOpName = (typeof EDIT_OP_NAMES)[number];

const IMMUTABLE_CLIP_FIELDS = ["id", "kind"] as const;

export const EDIT_OPS = {
  add_clip: defineOp({
    title: "Add a clip on a new top track, or at the end of a given track",
    input: z.strictObject({ clip: clipSchema, trackId: id.optional() }),
    apply: (t, { clip, trackId }) => {
      if (allClips(t).some((c) => c.id === clip.id))
        throw new EditError("invalid_op", `a clip "${clip.id}" already exists`);
      if (trackId) return done(appendTo(t, requireTrack(t, trackId).id, clip));
      return done({ ...t, tracks: [...t.tracks, { id: uniqueTrackId(t), clips: [clip] }] });
    },
  }),
  remove_clip: defineOp({
    title: "Remove a clip",
    input: z.strictObject({ clipId: id }),
    apply: (t, { clipId }) => {
      findClip(t, clipId);
      return done(withoutClip(t, clipId));
    },
  }),
  move_clip: defineOp({
    title: "Move a clip to another start frame and/or track",
    input: z.strictObject({ clipId: id, start: frame.optional(), trackId: id.optional() }),
    apply: (t, { clipId, start, trackId }) => {
      const current = findClip(t, clipId);
      const moved =
        start === undefined || start === current.start ? current : { ...current, start };
      const currentTrack = t.tracks.find((track) => track.clips.includes(current))?.id;
      if (!trackId || trackId === currentTrack) return done(replaceClip(t, moved));
      requireTrack(t, trackId);
      return done(appendTo(withoutClip(t, clipId), trackId, moved));
    },
  }),
  set_clip_duration: defineOp({
    title: "Move a clip's right edge: how many frames it shows",
    input: z.strictObject({ clipId: id, duration: frame.min(1) }),
    apply: (t, { clipId, duration }) => {
      const current = findClip(t, clipId);
      return done(duration === current.duration ? t : replaceClip(t, { ...current, duration }));
    },
  }),
  trim_clip_start: defineOp({
    title: "Move a clip's left edge, keeping its content anchored (media skips into its source)",
    input: z.strictObject({ clipId: id, start: frame }),
    apply: (t, { clipId, start }) => {
      const trimmed = trimClipStart(findClip(t, clipId), start, t.fps);
      const warnings =
        trimmed.start === start
          ? []
          : [
              `trim_clip_start clamped "${clipId}" to frame ${trimmed.start}: the clip has no content before it or must keep one frame`,
            ];
      return done(replaceClip(t, trimmed), warnings);
    },
  }),
  split_clip: defineOp({
    title:
      "Cut a clip in two at a timeline frame; the right half gets newClipId (default <clipId>-2)",
    input: z.strictObject({ clipId: id, frame: frame.min(1), newClipId: id.optional() }),
    apply: (t, { clipId, frame: at, newClipId }) => {
      const current = findClip(t, clipId);
      if (!inside(current, at))
        throw new EditError(
          "invalid_op",
          `frame ${at} is not inside "${clipId}" (frames ${current.start}-${clipEnd(current)})`,
        );
      const taken = clipIds(t);
      if (newClipId && taken.has(newClipId))
        throw new EditError("invalid_op", `a clip "${newClipId}" already exists`);
      const halves = splitClip(current, at, t.fps, newClipId ?? nextClipId(taken, clipId));
      return done({
        ...t,
        tracks: t.tracks.map((track) => ({
          ...track,
          clips: track.clips.flatMap((c) => (c === current ? halves : [c])),
        })),
      });
    },
  }),
  split_at: defineOp({
    title: "Blade every clip under a timeline frame, on every unlocked track or the given ones",
    input: z.strictObject({ frame, trackIds: z.array(id).min(1).optional() }),
    apply: (t, { frame: at, trackIds }) => {
      const chosen = trackIds
        ? trackIds.map((trackId) => requireTrack(t, trackId))
        : t.tracks.filter((track) => !track.locked);
      const tracks = new Set(chosen.map((track) => track.id));
      const cut = t.tracks.flatMap((track) =>
        tracks.has(track.id) ? track.clips.filter((c) => inside(c, at)) : [],
      );
      if (!cut.length) return done(t);
      const taken = clipIds(t);
      const split = (c: Clip) =>
        cut.includes(c) ? splitClip(c, at, t.fps, nextClipId(taken, c.id)) : [c];
      return done({
        ...t,
        tracks: t.tracks.map((track) => ({ ...track, clips: track.clips.flatMap(split) })),
      });
    },
  }),
  update_clip: defineOp({
    title: "Change a clip's fields (props, style, box, volume, ...); id and kind stay",
    input: z.strictObject({ clipId: id, set: z.record(z.string(), z.unknown()) }),
    apply: (t, { clipId, set }) => {
      const touched = IMMUTABLE_CLIP_FIELDS.filter((field) => field in set);
      if (touched.length)
        throw new EditError("invalid_op", `update_clip cannot change ${touched.join(", ")}`);
      return done(replaceClip(t, validClip({ ...findClip(t, clipId), ...set })));
    },
  }),
  add_track: defineOp({
    title: "Add an empty track; index 0 is the bottom layer",
    input: z.strictObject({ trackId: id.optional(), index: z.number().int().min(0).optional() }),
    apply: (t, { trackId, index }) => {
      const newId = trackId ?? uniqueTrackId(t);
      if (t.tracks.some((track) => track.id === newId))
        throw new EditError("invalid_op", `a track "${newId}" already exists`);
      const tracks = [...t.tracks];
      tracks.splice(index ?? tracks.length, 0, { id: newId, clips: [] });
      return done({ ...t, tracks });
    },
  }),
  remove_track: defineOp({
    title: "Remove a track and every clip on it",
    input: z.strictObject({ trackId: id }),
    apply: (t, { trackId }) => {
      requireTrack(t, trackId);
      return done({ ...t, tracks: t.tracks.filter((track) => track.id !== trackId) });
    },
  }),
  update_canvas: defineOp({
    title: "Change the canvas size, frame rate, length or background",
    input: z.strictObject({
      width: z.number().int().positive().optional(),
      height: z.number().int().positive().optional(),
      fps: z.number().positive().optional(),
      durationInFrames: frame.min(1).optional(),
      background: paintCssSchema.optional(),
    }),
    apply: (t, changes) => {
      const changed = Object.entries(changes).some(
        ([key, value]) => value !== undefined && t[key as keyof typeof changes] !== value,
      );
      return done(changed ? { ...t, ...changes } : t);
    },
  }),
  set_asset: defineOp({
    title: "Add or repoint an asset id to a local file or URL",
    input: z.strictObject({ assetId: id, src: z.string().min(1) }),
    apply: (t, { assetId, src }) =>
      done(
        t.assets[assetId]?.src === src ? t : { ...t, assets: { ...t.assets, [assetId]: { src } } },
      ),
  }),
  ...TRIM_OPS,
  ...ELEMENT_OPS,
  ...TEMPLATE_OPS,
  ...STYLE_OPS,
} satisfies Record<EditOpName, EditOp<z.ZodType>>;

/** Enforced after every op rather than inside each: a track locked before the op must come out of it unchanged. */
const assertLockedTracksKept = (before: Timeline, after: Timeline) => {
  for (const track of before.tracks.filter((t) => t.locked)) {
    const kept = after.tracks.find((t) => t.id === track.id);
    if (!kept)
      throw new EditError(
        "locked",
        `track "${track.id}" is locked; unlock it with set_track first`,
      );
    if (kept.clips !== track.clips && !deepEqual(kept.clips, track.clips))
      throw new EditError(
        "locked",
        `track "${track.id}" is locked; unlock it with set_track first`,
      );
  }
};

export const opCallSchema = z.strictObject({
  op: z.enum(EDIT_OP_NAMES),
  input: z.record(z.string(), z.unknown()),
});

const typedCall = (name: EditOpName) =>
  z
    .strictObject({ op: z.literal(name), input: EDIT_OPS[name].input })
    .describe(EDIT_OPS[name].title);
const [firstOp, ...otherOps] = EDIT_OP_NAMES;

/** One op call with that op's own input schema: what a tool schema shows so every edit's fields are spelled out. */
export const typedOpCallSchema = z.discriminatedUnion("op", [
  typedCall(firstOp),
  ...otherOps.map(typedCall),
]);
export type OpCall = { op: EditOpName; input: unknown };

const isOpName = (name: string): name is EditOpName =>
  (EDIT_OP_NAMES as readonly string[]).includes(name);

/** Applies calls in order to a working copy; any failure throws with the failing `opIndex` and nothing is kept. */
export const applyOps = (
  timeline: Timeline,
  calls: readonly OpCall[],
  context: OpContext = NO_CONTEXT,
): OpResult =>
  calls.reduce<OpResult>(
    (acc, call, index) => {
      if (!isOpName(call.op)) throw new EditError("invalid_op", `unknown op "${call.op}"`, index);
      const op: EditOp<z.ZodType> = EDIT_OPS[call.op];
      const parsed = op.input.safeParse(call.input);
      if (!parsed.success)
        throw new EditError("invalid_op", `${call.op}: ${z.prettifyError(parsed.error)}`, index);
      try {
        const next = op.apply(acc.timeline, parsed.data, context);
        assertLockedTracksKept(acc.timeline, next.timeline);
        return { timeline: next.timeline, warnings: [...acc.warnings, ...next.warnings] };
      } catch (error) {
        if (error instanceof EditError)
          throw new EditError(error.code, `${call.op}: ${error.message}`, index, error.problems);
        throw error;
      }
    },
    { timeline, warnings: [] },
  );

/** Every op with its title and input JSON Schema: what an agent reads before editing. */
export const editOpCatalogue = () =>
  EDIT_OP_NAMES.map((op) => ({
    op,
    title: EDIT_OPS[op].title,
    input: z.toJSONSchema(EDIT_OPS[op].input),
  }));
