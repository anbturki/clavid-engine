import { z } from "zod";
import { contains, insertAt, mapChildren, removeElement, replaceElement } from "../element-tree";
import {
  bindingVocabulary,
  type Element,
  elementKeyframeSchema,
  elementSchema,
  GEOMETRIES,
  LOOP_MODES,
  PRIMITIVE,
  textUnitsSchema,
} from "../elements";
import type { Track } from "../schema";
import { defineOp, frame, id } from "./define";
import {
  assertNewIds,
  type Composition,
  checkComposition,
  describeElement,
  freeElementId,
  requireComposition,
  requireContainer,
  requireElement,
  withElements,
} from "./element-parts";
import { EditError } from "./errors";
import { clipIds, done, freeId, uniqueTrackId } from "./parts";

export const ELEMENT_OP_NAMES = [
  "add_element",
  "update_element",
  "remove_element",
  "move_element",
  "group_elements",
  "ungroup",
  "break_apart",
] as const;
export type ElementOpName = (typeof ELEMENT_OP_NAMES)[number];

const index = z.number().int().min(0);
const settings = z
  .record(z.string(), z.unknown())
  .describe("Settings by name, as list_element_kinds lists them for this element type");

const POSITION = ["x", "y"] as const;
const SIZE = ["width", "height"] as const;
const CARRIED: readonly string[] = [...POSITION, ...SIZE];
const DEFAULT_GROUP_ID = "group";
const DEFAULT_GROUP_NAME = "Group";

/** An update's field: left out keeps the current value, null clears it. */
const changed = <T>(requested: T | null | undefined, current: T | undefined) =>
  requested === undefined ? current : (requested ?? undefined);

/** Each named entry replaces the current one, null removes it; nothing left gives undefined. */
const mergedByName = <V>(
  current: Readonly<Record<string, V>> | undefined,
  changes: Readonly<Record<string, V | null>> | undefined,
) => {
  if (changes === undefined) return current;
  const next: Record<string, V> = { ...current };
  for (const [name, value] of Object.entries(changes)) {
    if (value === null) delete next[name];
    else next[name] = value;
  }
  return Object.keys(next).length ? next : undefined;
};

const withMotion = (
  element: Element,
  keyframes: Element["keyframes"],
  loops: Element["loops"],
  units: Element["units"],
): Element => {
  const { keyframes: _keyframes, loops: _loops, units: _units, ...rest } = element;
  const next: Element = rest;
  if (keyframes) next.keyframes = keyframes;
  if (loops) next.loops = loops;
  if (units) next.units = units;
  return next;
};

const untimed = (element: Element): Element => {
  const { start: _start, duration: _duration, ...rest } = element;
  return rest;
};

const retimed = (element: Element, start: number | undefined, duration: number | undefined) => {
  const next = untimed(element);
  if (start !== undefined) next.start = start;
  if (duration !== undefined) next.duration = duration;
  return next;
};

/** A child of a dissolved group, placed and timed so it shows where and when it did inside the group. */
const lifted = (group: Element, child: Element): Element => {
  const offset = group.start ?? 0;
  const start = offset + (child.start ?? 0);
  const keepsStart = child.start !== undefined || start !== 0;
  const groupEnd =
    group.duration === undefined ? undefined : Math.max(1, group.duration - (child.start ?? 0));
  const next = retimed(child, keepsStart ? start : undefined, child.duration ?? groupEnd);
  const props = { ...child.props };
  for (const axis of POSITION) {
    const by = group.props[axis];
    if (typeof by !== "number") continue;
    const own = props[axis];
    props[axis] = (typeof own === "number" ? own : 0) + by;
  }
  for (const side of SIZE) {
    if (props[side] === undefined && group.props[side] !== undefined)
      props[side] = group.props[side];
  }
  return { ...next, props };
};

const lostOnUngroup = (group: Element) => {
  const settingsLost = Object.keys(group.props).filter((name) => !CARRIED.includes(name));
  const animated = group.keyframes !== undefined || group.loops !== undefined;
  if (!settingsLost.length && !animated) return [];
  const what = [...settingsLost, ...(animated ? ["its animation"] : [])].join(", ");
  return [`${describeElement(group)} was ungrouped: ${what} no longer apply to its elements`];
};

const parentOf = (clip: Composition, elementId: string) =>
  requireElement(clip, elementId).parent?.id;

const siblingsOf = (clip: Composition, parentId: string | undefined) =>
  parentId === undefined ? clip.elements : (requireElement(clip, parentId).element.children ?? []);

const breakApart = (clip: Composition, taken: Set<string>) => {
  const warnings: string[] = [];
  const pieces = clip.elements.flatMap((element) => {
    const offset = element.start ?? 0;
    const room = clip.duration - offset;
    if (room <= 0) {
      warnings.push(`${describeElement(element)} starts after the clip ends, so it was left out`);
      return [];
    }
    const wanted = element.duration ?? room;
    if (wanted > room)
      warnings.push(
        `${describeElement(element)} ran past the clip, so it was cut at the clip's end`,
      );
    const base = `${clip.id}-${element.id}`;
    const pieceId = freeId(taken, base);
    taken.add(pieceId);
    const { keyframes: _keyframes, transitionIn: _in, transitionOut: _out, ...look } = clip;
    const piece: Composition = {
      ...look,
      id: pieceId,
      start: clip.start + offset,
      duration: Math.min(wanted, room),
      label: element.name,
      elements: [untimed(element)],
    };
    return [piece];
  });
  if (clip.keyframes || clip.transitionIn || clip.transitionOut)
    warnings.push(`the clip's own animation and transitions were not carried to the new clips`);
  return { pieces, warnings };
};

export const ELEMENT_OPS = {
  add_element: defineOp({
    title:
      "Add an element to a composition clip: at the top level or inside a group (parentId), at a position (index 0 is drawn first, at the back)",
    input: z.strictObject({
      clipId: id,
      element: elementSchema,
      parentId: id.optional(),
      index: index.optional(),
    }),
    apply: (t, { clipId, element, parentId, index: at }, context) => {
      const clip = requireComposition(t, clipId);
      assertNewIds(clip, [element]);
      if (parentId !== undefined) requireContainer(clip, parentId);
      return withElements(
        t,
        clip,
        mapChildren(clip.elements, parentId, (children) => insertAt(children, at, element)),
        context,
      );
    },
  }),
  update_element: defineOp({
    title: `Change an element: merge settings (props), remove settings (unset), rename it, change its outline or its timing (null clears start or duration), and animate it: keyframes and loops by setting name, units for a text that animates word by word, line by line or letter by letter.\n${bindingVocabulary()}`,
    input: z.strictObject({
      clipId: id,
      elementId: id,
      props: settings.optional(),
      unset: z.array(z.string().min(1)).optional(),
      name: z.string().min(1).optional(),
      geometry: z.enum(GEOMETRIES).optional(),
      start: frame.nullable().optional().describe("Frames after its parent starts"),
      duration: frame.min(1).nullable().optional(),
      keyframes: z
        .record(z.string(), z.array(elementKeyframeSchema).min(1).nullable())
        .optional()
        .describe(
          "Keyframes by setting name, frames relative to the element's start, in order; a setting given here replaces its keyframes, null removes them",
        ),
      loops: z
        .record(z.string(), z.enum(LOOP_MODES).nullable())
        .optional()
        .describe("What each animated setting does after its last keyframe; null removes it"),
      units: textUnitsSchema
        .nullable()
        .optional()
        .describe("A text's per word, line or letter animation, replaced whole; null removes it"),
    }),
    apply: (t, input, context) => {
      const clip = requireComposition(t, input.clipId);
      const current = requireElement(clip, input.elementId).element;
      const merged = { ...current.props, ...input.props };
      for (const setting of input.unset ?? []) delete merged[setting];
      const timed = retimed(
        { ...current, props: merged },
        changed(input.start, current.start),
        changed(input.duration, current.duration),
      );
      const next = withMotion(
        timed,
        mergedByName(current.keyframes, input.keyframes),
        mergedByName(current.loops, input.loops),
        changed(input.units, current.units),
      );
      if (input.name !== undefined) next.name = input.name;
      if (input.geometry !== undefined) next.geometry = input.geometry;
      return withElements(t, clip, replaceElement(clip.elements, next), context);
    },
  }),
  remove_element: defineOp({
    title: "Remove an element, with everything inside it",
    input: z.strictObject({ clipId: id, elementId: id }),
    apply: (t, { clipId, elementId }, context) => {
      const clip = requireComposition(t, clipId);
      requireElement(clip, elementId);
      return withElements(t, clip, removeElement(clip.elements, elementId), context);
    },
  }),
  move_element: defineOp({
    title:
      "Move an element to another position (index) and/or into another group (parentId; null moves it to the top level)",
    input: z.strictObject({
      clipId: id,
      elementId: id,
      parentId: id.nullable().optional(),
      index: index.optional(),
    }),
    apply: (t, { clipId, elementId, parentId, index: at }, context) => {
      const clip = requireComposition(t, clipId);
      const { element, parent } = requireElement(clip, elementId);
      const target = parentId === undefined ? parent?.id : (parentId ?? undefined);
      if (target !== undefined) {
        const container = requireContainer(clip, target);
        if (contains(element, container.id)) {
          const where = container.id === element.id ? "itself" : "its own children";
          throw new EditError(
            "invalid_op",
            `${describeElement(element)} cannot go inside ${where}`,
          );
        }
      }
      const without = removeElement(clip.elements, elementId);
      return withElements(
        t,
        clip,
        mapChildren(without, target, (children) => insertAt(children, at, element)),
        context,
      );
    },
  }),
  group_elements: defineOp({
    title:
      "Put elements that share a parent into a new group, where the first of them was; their order, timing and position stay",
    input: z.strictObject({
      clipId: id,
      elementIds: z.array(id).min(1),
      groupId: id.optional(),
      name: z.string().min(1).optional(),
    }),
    apply: (t, { clipId, elementIds, groupId, name }, context) => {
      const clip = requireComposition(t, clipId);
      const chosen = new Set(elementIds);
      const parents = new Set([...chosen].map((elementId) => parentOf(clip, elementId)));
      if (parents.size > 1)
        throw new EditError(
          "invalid_op",
          `elements to group must share the same parent: ${[...chosen].join(", ")} do not`,
        );
      const [parentId] = parents;
      const newId = groupId ?? freeElementId(clip, DEFAULT_GROUP_ID);
      const siblings = siblingsOf(clip, parentId);
      const group: Element = {
        id: newId,
        primitive: PRIMITIVE.group,
        name: name ?? DEFAULT_GROUP_NAME,
        props: {},
        children: siblings.filter((e) => chosen.has(e.id)),
      };
      assertNewIds(clip, [{ ...group, children: [] }]);
      const at = siblings.findIndex((e) => chosen.has(e.id));
      return withElements(
        t,
        clip,
        mapChildren(clip.elements, parentId, (children) =>
          insertAt(
            children.filter((e) => !chosen.has(e.id)),
            at,
            group,
          ),
        ),
        context,
      );
    },
  }),
  ungroup: defineOp({
    title:
      "Dissolve a group: its elements take its place, keeping when and where they show (its position and timing move onto them)",
    input: z.strictObject({ clipId: id, groupId: id }),
    apply: (t, { clipId, groupId }, context) => {
      const clip = requireComposition(t, clipId);
      const { element: group, parent } = requireElement(clip, groupId);
      if (group.primitive !== PRIMITIVE.group)
        throw new EditError("invalid_op", `${describeElement(group)} is not a group`);
      const children = (group.children ?? []).map((child) => lifted(group, child));
      return withElements(
        t,
        clip,
        mapChildren(clip.elements, parent?.id, (siblings) =>
          siblings.flatMap((e) => (e.id === group.id ? children : [e])),
        ),
        context,
        lostOnUngroup(group),
      );
    },
  }),
  break_apart: defineOp({
    title:
      "Split a composition into one composition clip per top-level element, each on its own track in the same stacking order, keeping when each shows",
    input: z.strictObject({ clipId: id }),
    apply: (t, { clipId }, context) => {
      const clip = requireComposition(t, clipId);
      if (!clip.elements.length)
        throw new EditError("invalid_op", `"${clipId}" has no elements to break apart`);
      const taken = clipIds(t);
      taken.delete(clip.id);
      const { pieces, warnings } = breakApart(clip, taken);
      if (!pieces.length)
        throw new EditError(
          "invalid_op",
          `none of the elements of "${clipId}" show during the clip`,
        );
      const home = t.tracks.findIndex((track) => track.clips.includes(clip));
      const [first, ...rest] = pieces;
      const tracks: Track[] = t.tracks.map((track) => ({
        ...track,
        clips: track.clips.map((c) => (c === clip && first ? first : c)),
      }));
      let next = { ...t, tracks };
      rest.forEach((piece, i) => {
        const added: Track = { id: uniqueTrackId(next), clips: [piece] };
        next = { ...next, tracks: insertAt(next.tracks, home + 1 + i, added) };
      });
      for (const piece of pieces) warnings.push(...checkComposition(next, piece, context));
      return done(next, warnings);
    },
  }),
};
