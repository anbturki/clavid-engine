import { z } from "zod";
import { ASPECTS } from "../aspects";
import { elementSchema } from "../elements/schema";
import { type Vars, variableSchema, varNameSchema } from "../elements/variables";

const word = z
  .string()
  .regex(
    /^[A-Za-z][A-Za-z0-9_-]{0,63}$/,
    "use letters, digits, dash or underscore, starting with a letter",
  );

/** A composition variable with a plain label; placing the template copies it onto the clip without the label. */
export const templateVariableSchema = variableSchema.extend({
  label: z.string().max(200).optional(),
});

/** A part of the template meant to change on each use: one setting of one element. */
export const templateSlotSchema = z.strictObject({
  name: word,
  label: z.string().min(1).max(200),
  element: z.string().min(1),
  property: z.string().min(1),
});

/** A named look: settings to lay over elements, by element id. */
export const templateVariationSchema = z.strictObject({
  name: word,
  label: z.string().max(200).optional(),
  props: z.record(z.string(), z.record(z.string(), z.unknown())),
});

export const TEMPLATE_NAME_MAX = 120;

const contentFields = {
  elements: z.array(elementSchema).min(1),
  duration: z.number().int().min(1),
  vars: z.record(varNameSchema, templateVariableSchema),
  slots: z.array(templateSlotSchema),
  variations: z.array(templateVariationSchema),
  sizes: z.array(z.enum(ASPECTS)),
};

const fields = {
  name: z.string().trim().min(1).max(TEMPLATE_NAME_MAX),
  description: z.string().max(2000),
  tags: z.array(z.string().min(1).max(40)).max(20),
};

/** The design itself: the element tree plus what can change between uses. `duration` is the suggested length in frames. */
export const templateContentSchema = z.strictObject({
  elements: contentFields.elements,
  duration: contentFields.duration.optional(),
  vars: contentFields.vars.default({}),
  slots: contentFields.slots.default([]),
  variations: contentFields.variations.default([]),
  sizes: contentFields.sizes.default([]),
});

export const templateInputSchema = templateContentSchema.extend({
  name: fields.name,
  description: fields.description.default(""),
  tags: fields.tags.default([]),
});

/** Fields to change; the ones left out stay as they are. */
export const templateChangesSchema = z
  .strictObject({
    ...fields,
    ...contentFields,
  })
  .partial();

export type TemplateContent = z.infer<typeof templateContentSchema>;
export type TemplateInput = z.infer<typeof templateInputSchema>;
export type TemplateChanges = z.infer<typeof templateChangesSchema>;
export type TemplateSlot = z.infer<typeof templateSlotSchema>;
export type TemplateVariation = z.infer<typeof templateVariationSchema>;
export type TemplateVariable = z.infer<typeof templateVariableSchema>;

/** The template's variables as a composition clip holds them. */
export const clipVars = (vars: Record<string, TemplateVariable>): Vars =>
  Object.fromEntries(
    Object.entries(vars).map(([name, { label: _label, ...variable }]) => [name, variable]),
  );

/** What an edit op needs of a stored template. */
export type TemplateSnapshot = TemplateContent & { id: string; name: string; version: number };
