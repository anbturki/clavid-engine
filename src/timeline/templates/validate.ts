import { locate } from "../element-tree";
import {
  type Catalogue,
  type ElementChecks,
  type ElementProblem,
  elementProblems,
  findProperty,
  PLATFORM_CATALOGUE,
  PLATFORM_EASINGS,
  tokenValues,
  varsProblems,
} from "../elements";
import { clipVars, type TemplateContent } from "./schema";

/** Timing is checked against this when a template names no length. */
const OPEN_SPAN = 1_000_000;

/** A template names media by file; which files exist is checked when it is placed in a video. */
const ANY_ASSET: Record<string, unknown> = new Proxy({}, { has: () => true });

const settingProblem = (
  content: TemplateContent,
  catalogue: Catalogue,
  elementId: string,
  property: string,
): string | undefined => {
  const found = locate(content.elements, elementId)?.element;
  if (!found) return `no element "${elementId}" in this template`;
  if (!findProperty(catalogue, property, found.primitive, found.geometry))
    return `"${property}" is not a setting of element "${found.name}"`;
  return undefined;
};

const slotProblems = (content: TemplateContent, catalogue: Catalogue): ElementProblem[] => {
  const seen = new Set<string>();
  return content.slots.flatMap((slot, i) => {
    const path = `slots.${i}`;
    const problems: ElementProblem[] = [];
    if (seen.has(slot.name))
      problems.push({ path: `${path}.name`, message: `slot "${slot.name}" is named twice` });
    seen.add(slot.name);
    const problem = settingProblem(content, catalogue, slot.element, slot.property);
    if (problem) problems.push({ path, message: `slot "${slot.name}": ${problem}` });
    return problems;
  });
};

const variationProblems = (content: TemplateContent, catalogue: Catalogue): ElementProblem[] =>
  content.variations.flatMap((variation, i) =>
    Object.entries(variation.props).flatMap(([elementId, props]) =>
      Object.keys(props).flatMap((property) => {
        const problem = settingProblem(content, catalogue, elementId, property);
        if (!problem) return [];
        return [
          {
            path: `variations.${i}.props.${elementId}.${property}`,
            message: `variation "${variation.name}": ${problem}`,
          },
        ];
      }),
    ),
  );

/** Checks a template's element tree against the property catalogue, and that slots and variations point at real settings. */
export const templateProblems = (
  content: TemplateContent,
  catalogue: Catalogue = PLATFORM_CATALOGUE,
): ElementChecks => {
  const vars = clipVars(content.vars);
  const checks = elementProblems(content.elements, {
    path: "elements",
    duration: content.duration ?? OPEN_SPAN,
    catalogue,
    assets: ANY_ASSET,
    vars,
  });
  return {
    errors: [
      ...checks.errors,
      ...slotProblems(content, catalogue),
      ...variationProblems(content, catalogue),
      ...varsProblems(vars, "vars", { tokens: tokenValues(), easings: PLATFORM_EASINGS }),
    ],
    warnings: checks.warnings,
  };
};
