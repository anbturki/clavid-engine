/**
 * History patches: the RFC 6902 subset `add`, `remove`, `replace` and `test`, with RFC 6901 pointers.
 * Diffs work at clip granularity: a changed clip is replaced whole, preceded by a `test` of its old value,
 * so an inverse applied to a document that moved on fails as a whole instead of corrupting it.
 */
import type { Timeline } from "./schema";

export const PATCH_OPS = ["add", "remove", "replace", "test"] as const;
export type PatchOpName = (typeof PATCH_OPS)[number];
const [ADD, REMOVE, REPLACE, TEST] = PATCH_OPS;

export type PatchOp = { op: PatchOpName; path: string; value?: unknown };
export type TimelinePatches = { forward: PatchOp[]; inverse: PatchOp[] };

/** A `test` failed or a path was missing: the patch was written for a different document. */
export class PatchConflict extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PatchConflict";
  }
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Container = Json[] | { [key: string]: Json };

const ROOT = "";

const escapeToken = (token: string) => token.replace(/~/g, "~0").replace(/\//g, "~1");
const unescapeToken = (token: string) => token.replace(/~1/g, "/").replace(/~0/g, "~");
const pointer = (...tokens: (string | number)[]) =>
  tokens.map((t) => `/${escapeToken(String(t))}`).join("");

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const deepEqual = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a).filter((k) => a[k] !== undefined);
    const other = Object.keys(b).filter((k) => b[k] !== undefined);
    return keys.length === other.length && keys.every((k) => deepEqual(a[k], b[k]));
  }
  return false;
};

const change = (out: PatchOp[], path: string, before: unknown, after: unknown) => {
  if (before === after || deepEqual(before, after)) return;
  if (before === undefined) {
    out.push({ op: ADD, path, value: after });
    return;
  }
  out.push({ op: TEST, path, value: before });
  out.push(after === undefined ? { op: REMOVE, path } : { op: REPLACE, path, value: after });
};

const keysOf = (...objects: object[]) => [...new Set(objects.flatMap((o) => Object.keys(o)))];
const sameIds = (a: readonly { id: string }[], b: readonly { id: string }[]) =>
  a.length === b.length && a.every((item, i) => item.id === b[i].id);
const field = (object: object, key: string): unknown => (object as Record<string, unknown>)[key];

const build = (a: Timeline, b: Timeline): PatchOp[] => {
  const out: PatchOp[] = [];
  if (a === b) return out;
  for (const key of keysOf(a, b).filter((k) => k !== "tracks" && k !== "assets"))
    change(out, pointer(key), field(a, key), field(b, key));
  if (a.assets !== b.assets)
    for (const key of keysOf(a.assets, b.assets))
      change(out, pointer("assets", key), a.assets[key], b.assets[key]);
  if (a.tracks === b.tracks) return out;
  if (!sameIds(a.tracks, b.tracks)) {
    change(out, pointer("tracks"), a.tracks, b.tracks);
    return out;
  }
  a.tracks.forEach((before, i) => {
    const after = b.tracks[i];
    if (before === after) return;
    for (const key of keysOf(before, after).filter((k) => k !== "clips"))
      change(out, pointer("tracks", i, key), field(before, key), field(after, key));
    if (!sameIds(before.clips, after.clips))
      change(out, pointer("tracks", i, "clips"), before.clips, after.clips);
    else
      for (const [j, clip] of before.clips.entries())
        change(out, pointer("tracks", i, "clips", j), clip, after.clips[j]);
  });
  return out;
};

/** Forward turns `before` into `after`; inverse turns it back. Both are empty when nothing changed. */
export const diffTimelines = (before: Timeline, after: Timeline): TimelinePatches => ({
  forward: build(before, after),
  inverse: build(after, before),
});

const tokensOf = (path: string) => {
  if (!path.startsWith("/")) throw new PatchConflict(`"${path}" is not a JSON pointer`);
  return path.slice(1).split("/").map(unescapeToken);
};

const childOf = (container: Container, token: string): Json | undefined => {
  if (Array.isArray(container)) return /^\d+$/.test(token) ? container[Number(token)] : undefined;
  return Object.hasOwn(container, token) ? container[token] : undefined;
};

const parentOf = (root: Json, tokens: readonly string[], path: string): Container => {
  let node: Json | undefined = root;
  for (const token of tokens.slice(0, -1)) {
    if (typeof node !== "object" || node === null) throw new PatchConflict(`no parent for ${path}`);
    node = childOf(node, token);
  }
  if (typeof node !== "object" || node === null) throw new PatchConflict(`no parent for ${path}`);
  return node;
};

const applyOne = (root: Json, op: PatchOp) => {
  const tokens = tokensOf(op.path);
  const parent = parentOf(root, tokens, op.path);
  const key = tokens[tokens.length - 1];
  const existing = childOf(parent, key);
  const value = structuredClone(op.value) as Json;
  if (op.op === TEST) {
    if (!deepEqual(existing, op.value))
      throw new PatchConflict(`${op.path} is not what the patch expects`);
    return;
  }
  if (op.op !== ADD && existing === undefined) throw new PatchConflict(`${op.path} does not exist`);
  if (Array.isArray(parent)) {
    const index = key === "-" ? parent.length : Number(key);
    if (op.op === ADD) parent.splice(index, 0, value);
    else if (op.op === REMOVE) parent.splice(index, 1);
    else parent[index] = value;
    return;
  }
  if (op.op === REMOVE) delete parent[key];
  else parent[key] = value;
};

/** Applies every op to a copy; the input is never changed, and any conflict throws before a partial result escapes. */
export const applyPatch = (timeline: Timeline | undefined, patch: readonly PatchOp[]): Timeline => {
  let root = structuredClone(timeline ?? null) as unknown as Json;
  for (const op of patch) {
    if (op.path === ROOT && op.op === REPLACE) root = structuredClone(op.value) as Json;
    else if (op.path === ROOT)
      throw new PatchConflict(`only replace can target the whole document`);
    else applyOne(root, op);
  }
  return root as unknown as Timeline;
};

/** The whole document: how a history creates a timeline from nothing. */
export const replaceDocument = (timeline: Timeline): PatchOp[] => [
  { op: REPLACE, path: ROOT, value: timeline },
];

export type ChangeSummary = {
  clips: { added: string[]; updated: string[]; removed: string[] };
  tracks: { added: string[]; removed: string[] };
  document: string[];
};

/** Ids a caller can act on next, instead of positional paths that mean nothing without the document. */
export const summarize = (before: Timeline, after: Timeline): ChangeSummary => {
  const clipsOf = (t: Timeline) =>
    new Map(t.tracks.flatMap((track) => track.clips.map((c) => [c.id, c] as const)));
  const [a, b] = [clipsOf(before), clipsOf(after)];
  const trackIds = (t: Timeline) => new Set(t.tracks.map((track) => track.id));
  const [ta, tb] = [trackIds(before), trackIds(after)];
  return {
    clips: {
      added: [...b.keys()].filter((id) => !a.has(id)),
      updated: [...b.keys()].filter((id) => a.has(id) && !deepEqual(a.get(id), b.get(id))),
      removed: [...a.keys()].filter((id) => !b.has(id)),
    },
    tracks: {
      added: [...tb].filter((id) => !ta.has(id)),
      removed: [...ta].filter((id) => !tb.has(id)),
    },
    document: keysOf(before, after).filter(
      (k) => k !== "tracks" && !deepEqual(field(before, k), field(after, k)),
    ),
  };
};
