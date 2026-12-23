import { allowed, isTarget, type Target } from "./allowlist";
import { type Geometry, isGeometry, isPrimitive, type Primitive } from "./primitives";
import {
  LIST_ITEMS,
  type ListItem,
  type PlainValue,
  VALUE_TYPE,
  type ValueRange,
  type ValueType,
  valueProblem,
} from "./values";

export type PropertyGroup = { name: string; label: string };

/** One setting an element can have. Catalogue entries are data; only `target` must come from the renderer's allowlist. */
export type PropertyDefinition = {
  name: string;
  label: string;
  group: string;
  type: ValueType;
  item?: ListItem;
  range?: ValueRange;
  default?: PlainValue;
  target: Target;
  primitives: readonly Primitive[];
  geometries?: readonly Geometry[];
  animatable: boolean;
  help?: string;
};

export type Catalogue = {
  groups: readonly PropertyGroup[];
  properties: readonly PropertyDefinition[];
};

export type DefinitionProblem = { name: string; message: string };

const NAME = /^[a-z][a-zA-Z0-9]*$/;

const typeProblems = (def: PropertyDefinition): string[] => {
  const problems: string[] = [];
  if (!isTarget(def.target)) return [`target "${def.target}" is not one the renderer may set`];
  const target = allowed(def.target);
  if (target.accepts !== def.type)
    problems.push(`target "${def.target}" takes a ${target.accepts}, not a ${def.type}`);
  if (def.type === VALUE_TYPE.list && !LIST_ITEMS.some((i) => i === def.item))
    problems.push(`a list needs "item", one of ${LIST_ITEMS.join(", ")}`);
  if (def.type === VALUE_TYPE.choice) {
    const options = def.range?.options ?? [];
    const keywords = target.keywords ?? [];
    if (options.length === 0) problems.push("a choice needs range.options");
    const foreign = options.filter((o) => !keywords.includes(o));
    if (foreign.length)
      problems.push(`options ${foreign.join(", ")} are not allowed for "${def.target}"`);
  }
  return problems;
};

/** Why a definition cannot join the catalogue; empty when it can. */
export const definitionProblems = (def: PropertyDefinition): string[] => {
  const problems: string[] = [];
  if (!NAME.test(def.name)) problems.push("name must be a camelCase word like strokeWidth");
  if (def.label.trim() === "") problems.push("label must say what the setting is in plain words");
  if (def.primitives.length === 0 || !def.primitives.every(isPrimitive))
    problems.push("primitives must list the element types that have this setting");
  if (def.geometries && !def.geometries.every(isGeometry))
    problems.push("geometries must be shape outlines");
  problems.push(...typeProblems(def));
  if (problems.length === 0 && def.default !== undefined) {
    const wrong = valueProblem(def, def.default);
    if (wrong) problems.push(`default ${wrong}`);
  }
  return problems;
};

const overlaps = <T>(a: readonly T[] | undefined, b: readonly T[] | undefined) =>
  a === undefined || b === undefined || a.some((x) => b.includes(x));

/** Checks every definition, unique names, known groups, and that no two settings of one element write the same target. */
export const catalogueProblems = (catalogue: Catalogue): DefinitionProblem[] => {
  const groups = new Set(catalogue.groups.map((g) => g.name));
  const problems: DefinitionProblem[] = [];
  for (const def of catalogue.properties) {
    const add = (message: string) => problems.push({ name: def.name, message });
    definitionProblems(def).forEach(add);
    if (!groups.has(def.group)) add(`group "${def.group}" is not in the catalogue`);
    const sameElements = (other: PropertyDefinition) =>
      other !== def &&
      other.primitives.some((p) => def.primitives.includes(p)) &&
      overlaps(other.geometries, def.geometries);
    if (catalogue.properties.some((other) => sameElements(other) && other.name === def.name))
      add("name is used twice on the same elements");
    const clash = catalogue.properties.find(
      (other) => sameElements(other) && other.target === def.target,
    );
    if (clash) add(`writes "${def.target}" like "${clash.name}" on the same elements`);
  }
  return problems;
};

export const propertiesFor = (
  catalogue: Catalogue,
  primitive: Primitive,
  geometry?: Geometry,
): PropertyDefinition[] =>
  catalogue.properties.filter(
    (def) =>
      def.primitives.includes(primitive) &&
      (def.geometries === undefined ||
        (geometry !== undefined && def.geometries.includes(geometry))),
  );

export const findProperty = (
  catalogue: Catalogue,
  name: string,
  primitive: Primitive,
  geometry?: Geometry,
) => propertiesFor(catalogue, primitive, geometry).find((def) => def.name === name);
