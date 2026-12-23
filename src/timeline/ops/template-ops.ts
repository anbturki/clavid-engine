import { z } from "zod";
import { layoutOf } from "../aspects";
import { locate, replaceElement } from "../element-tree";
import type { Element } from "../elements";
import { boxSchema, CLIP_KIND } from "../schema";
import { clipVars, type TemplateSnapshot } from "../templates/schema";
import { defineOp, frame, id } from "./define";
import { type Composition, checkComposition } from "./element-parts";
import { EditError } from "./errors";
import { appendTo, clipIds, done, freeId, requireTrack, uniqueTrackId } from "./parts";

export const TEMPLATE_OP_NAMES = ["insert_template"] as const;
export type TemplateOpName = (typeof TEMPLATE_OP_NAMES)[number];

const FALLBACK_CLIP_ID = "template";

const clipIdFrom = (name: string) =>
  name.replace(/[^A-Za-z0-9_]+/g, "-").replace(/^-+|-+$/g, "") || FALLBACK_CLIP_ID;

type Placement = { variation?: string; slots?: Record<string, unknown> };

const withSettings = (elements: Element[], elementId: string, props: Record<string, unknown>) => {
  const found = locate(elements, elementId)?.element;
  if (!found)
    throw new EditError("invalid_op", `the template has no element "${elementId}" any more`);
  return replaceElement(elements, { ...found, props: { ...found.props, ...props } });
};

const varied = (template: TemplateSnapshot, name: string | undefined, elements: Element[]) => {
  if (name === undefined) return elements;
  const variation = template.variations.find((v) => v.name === name);
  if (!variation) {
    const names = template.variations.map((v) => v.name);
    const known = names.length ? `its variations are ${names.join(", ")}` : "it has no variations";
    throw new EditError("invalid_op", `no variation "${name}" in "${template.name}": ${known}`);
  }
  return Object.entries(variation.props).reduce(
    (tree, [elementId, props]) => withSettings(tree, elementId, props),
    elements,
  );
};

const filled = (
  template: TemplateSnapshot,
  values: Record<string, unknown> | undefined,
  elements: Element[],
) =>
  Object.entries(values ?? {}).reduce((tree, [name, value]) => {
    const slot = template.slots.find((s) => s.name === name);
    if (!slot) {
      const names = template.slots.map((s) => s.name);
      const known = names.length ? `its slots are ${names.join(", ")}` : "it has no slots";
      throw new EditError("invalid_op", `no slot "${name}" in "${template.name}": ${known}`);
    }
    return withSettings(tree, slot.element, { [slot.property]: value });
  }, elements);

/** A copy of the template's elements with a variation and slot values laid over it. */
export const placedElements = (template: TemplateSnapshot, placement: Placement = {}) =>
  filled(
    template,
    placement.slots,
    varied(template, placement.variation, structuredClone(template.elements)),
  );

export const TEMPLATE_OPS = {
  insert_template: defineOp({
    title:
      "Place a copy of a saved template as a new composition clip (on a new top track, or at the end of trackId), with its variables; later changes to the template do not change this copy",
    input: z.strictObject({
      templateId: id.describe("The template's id from list_templates"),
      start: frame,
      duration: frame.min(1).optional().describe("Frames; defaults to the template's own length"),
      clipId: id.optional(),
      trackId: id.optional(),
      box: boxSchema.optional(),
      variation: z.string().min(1).optional().describe("One of the template's variations by name"),
      slots: z
        .record(z.string(), z.unknown())
        .optional()
        .describe("Values for the template's slots, by slot name"),
    }),
    apply: (t, input, context) => {
      const template = context.templates.get(input.templateId);
      if (!template)
        throw new EditError(
          "not_found",
          `no template "${input.templateId}": list_templates shows every template's id`,
        );
      const duration = input.duration ?? template.duration;
      if (duration === undefined)
        throw new EditError(
          "invalid_op",
          `"${template.name}" has no length of its own: pass duration in frames`,
        );
      const taken = clipIds(t);
      if (input.clipId !== undefined && taken.has(input.clipId))
        throw new EditError("invalid_op", `a clip "${input.clipId}" already exists`);
      const clip: Composition = {
        id: input.clipId ?? freeId(taken, clipIdFrom(template.name)),
        kind: CLIP_KIND.composition,
        start: input.start,
        duration,
        label: template.name,
        template: template.id,
        vars: clipVars(template.vars),
        elements: placedElements(template, input),
      };
      if (input.box) clip.box = input.box;
      const placed = input.trackId
        ? appendTo(t, requireTrack(t, input.trackId).id, clip)
        : { ...t, tracks: [...t.tracks, { id: uniqueTrackId(t), clips: [clip] }] };
      const warnings = checkComposition(placed, clip, context);
      const { aspect } = layoutOf(t.width, t.height);
      if (template.sizes.length && !template.sizes.includes(aspect))
        warnings.push(
          `"${template.name}" was made for ${template.sizes.join(", ")}, and this video is ${aspect}`,
        );
      return done(placed, warnings);
    },
  }),
};
