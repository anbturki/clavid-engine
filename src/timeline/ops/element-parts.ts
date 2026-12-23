import { allElementIds, CONTAINERS, type Located, locate } from "../element-tree";
import {
  type Element,
  elementProblems,
  PLATFORM_CATALOGUE,
  PRIMITIVE_LABELS,
  tokenValues,
} from "../elements";
import { CLIP_KIND, type ClipOf, type Timeline } from "../schema";
import type { OpContext, OpResult } from "./define";
import { EditError } from "./errors";
import { done, findClip, freeId, replaceClip } from "./parts";

export type Composition = ClipOf<typeof CLIP_KIND.composition>;

export const describeElement = (element: Element) =>
  `${PRIMITIVE_LABELS[element.primitive]} "${element.name}"`;

export const requireComposition = (t: Timeline, clipId: string): Composition => {
  const clip = findClip(t, clipId);
  if (clip.kind !== CLIP_KIND.composition)
    throw new EditError(
      "invalid_op",
      `"${clipId}" is a ${clip.kind} clip, not a composition: only compositions hold elements`,
    );
  return clip;
};

export const requireElement = (clip: Composition, elementId: string): Located => {
  const found = locate(clip.elements, elementId);
  if (found) return found;
  const known = allElementIds(clip.elements);
  const listed = known.length ? `its elements are ${known.join(", ")}` : "it has no elements yet";
  throw new EditError("not_found", `no element "${elementId}" in "${clip.id}": ${listed}`);
};

export const requireContainer = (clip: Composition, parentId: string): Element => {
  const { element } = requireElement(clip, parentId);
  if (!CONTAINERS.includes(element.primitive))
    throw new EditError(
      "invalid_op",
      `${describeElement(element)} cannot hold other elements: put them together in a group`,
    );
  return element;
};

export const assertNewIds = (clip: Composition, added: readonly Element[]) => {
  const taken = new Set(allElementIds(clip.elements));
  const clash = allElementIds(added).find((id) => taken.has(id));
  if (clash)
    throw new EditError("invalid_op", `an element "${clash}" already exists in "${clip.id}"`);
};

export const freeElementId = (clip: Composition, base: string) =>
  freeId(new Set(allElementIds(clip.elements)), base);

const pathOf = (t: Timeline, clipId: string) => {
  for (const [ti, track] of t.tracks.entries()) {
    const ci = track.clips.findIndex((c) => c.id === clipId);
    if (ci >= 0) return `tracks.${ti}.clips.${ci}`;
  }
  throw new EditError("not_found", `no clip "${clipId}"`);
};

const indexPath = (elements: readonly Element[], elementId: string): string | undefined => {
  for (const [i, element] of elements.entries()) {
    if (element.id === elementId) return `${i}`;
    const inner = indexPath(element.children ?? [], elementId);
    if (inner !== undefined) return `${i}.children.${inner}`;
  }
  return undefined;
};

/** Where an element sits in the timeline, like `tracks.1.clips.0.elements.2.children.0`. */
export const elementPath = (t: Timeline, clip: Composition, elementId: string) => {
  const at = indexPath(clip.elements, elementId);
  if (at === undefined) requireElement(clip, elementId);
  return `${pathOf(t, clip.id)}.elements.${at}`;
};

/** Validates a composition's element tree where it sits; errors carry the exact path of each field to fix. */
export const checkComposition = (t: Timeline, clip: Composition, context: OpContext): string[] => {
  const checks = elementProblems(clip.elements, {
    path: `${pathOf(t, clip.id)}.elements`,
    duration: clip.duration,
    catalogue: PLATFORM_CATALOGUE,
    assets: t.assets,
    tokens: tokenValues(t.theme),
    easings: context.easings,
    vars: clip.vars,
  });
  if (checks.errors.length)
    throw new EditError(
      "invalid_op",
      checks.errors.map((p) => `${p.path}: ${p.message}`).join("; "),
      undefined,
      checks.errors,
    );
  return checks.warnings.map((p) => `${p.path}: ${p.message}`);
};

/** Puts the new element tree on the clip and checks it. */
export const withElements = (
  t: Timeline,
  clip: Composition,
  elements: Element[],
  context: OpContext,
  warnings: string[] = [],
): OpResult => {
  const next: Composition = { ...clip, elements };
  const timeline = replaceClip(t, next);
  return done(timeline, [...warnings, ...checkComposition(timeline, next, context)]);
};
