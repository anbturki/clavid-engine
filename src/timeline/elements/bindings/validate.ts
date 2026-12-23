import { LIST_ITEM, type PropertyDefinition, valueProblem } from "../../../elements";
import {
  BIND_SOURCE,
  type Binding,
  type BindingIssue,
  type BindSource,
  isRecord,
  parseBinding,
} from "./binding";
import {
  DATA_TYPE,
  type DataType,
  dataTypeOf,
  dataWords,
  settingTakes,
  takesWords,
} from "./data-types";

/** A variable as bindings see it. */
export type VarShape = { type: DataType; value: unknown };

/** What bindings may read where they are: the composition's variables, and the items of the nearest repeater. */
export type BindingTypes = {
  vars: ReadonlyMap<string, VarShape>;
  repeater?: { items: readonly unknown[] | undefined };
};

const SHOWN_VARS = 20;

const varNames = (types: BindingTypes) => {
  const names = [...types.vars.keys()];
  if (names.length === 0) return "this composition has no variables yet: add them under vars";
  return `its variables are: ${names.slice(0, SHOWN_VARS).join(", ")}`;
};

type Typed = { type: DataType } | { problem: string };

const typed = (type: DataType | undefined, problem: string): Typed =>
  type === undefined ? { problem } : { type };

const itemType = (items: readonly unknown[], field: string | undefined): Typed => {
  if (field === undefined) {
    if (items.some(isRecord))
      return {
        problem: 'each item is a record of fields: bind one field, like { "item": "title" }',
      };
    return typed(dataTypeOf(items), "the items mix numbers and texts, so no one type fits");
  }
  const values = items.map((item) => (isRecord(item) ? item[field] : undefined));
  if (values.some((v) => v === undefined))
    return { problem: `not every item has a field "${field}"` };
  return typed(dataTypeOf(values), `the items' "${field}" fields mix numbers and texts`);
};

const sourceType = (source: BindSource, types: BindingTypes): Typed => {
  switch (source.kind) {
    case BIND_SOURCE.var: {
      const shape = types.vars.get(source.name);
      return typed(shape?.type, `there is no variable "${source.name}": ${varNames(types)}`);
    }
    case BIND_SOURCE.time:
      return { type: DATA_TYPE.number };
    case BIND_SOURCE.index:
      return types.repeater
        ? { type: DATA_TYPE.number }
        : { problem: "index only exists inside a repeater's copies" };
    case BIND_SOURCE.item: {
      if (!types.repeater) return { problem: "item only exists inside a repeater's copies" };
      const { items } = types.repeater;
      if (!items)
        return {
          problem: "this repeater repeats a count, so its copies have no item: give it items",
        };
      return itemType(items, source.field);
    }
  }
};

const HINTS: Partial<Record<DataType, string>> = {
  [DATA_TYPE.number]: 'end with { "numberFormat": {} }, { "round": 0 } then { "suffix": "" }',
};

const finalProblem = (def: PropertyDefinition, type: DataType) => {
  if (settingTakes(def.type, type)) return undefined;
  const hint = def.type === DATA_TYPE.text ? HINTS[type] : undefined;
  const said = `needs ${def.type === DATA_TYPE.number ? "a number" : def.type}, but the binding gives ${dataWords(type)}`;
  return hint ? `${said}: ${hint}` : said;
};

const listProblem = (def: PropertyDefinition, binding: Binding, types: BindingTypes) => {
  if (binding.source.kind !== BIND_SOURCE.var || binding.steps.length) return undefined;
  const shape = types.vars.get(binding.source.name);
  if (!shape) return undefined;
  const wrong = valueProblem({ type: def.type, item: def.item ?? LIST_ITEM.number }, shape.value);
  return wrong && `gets variable "${binding.source.name}", whose value ${wrong}`;
};

/** Type-checks a binding from its source through each conversion to the setting; `at` is relative to the property. */
export const bindingProblems = (
  def: PropertyDefinition,
  value: Record<string, unknown>,
  types: BindingTypes,
): BindingIssue[] => {
  const parsed = parseBinding(value);
  if (!("binding" in parsed)) return parsed.issues;
  const { binding } = parsed;
  const start = sourceType(binding.source, types);
  if ("problem" in start) return [{ at: ".bind", message: start.problem }];
  let type = start.type;
  let from = "the binding's source";
  for (const [i, step] of binding.steps.entries()) {
    const { accepts } = step;
    if (!accepts.includes(type))
      return [
        {
          at: `.via.${i}`,
          message: `${step.kind} takes ${takesWords(accepts)}, but gets ${dataWords(type)} from ${from}`,
        },
      ];
    type = step.output;
    from = step.kind;
  }
  const problem = finalProblem(def, type) ?? listProblem(def, binding, types);
  return problem ? [{ at: "", message: problem }] : [];
};
