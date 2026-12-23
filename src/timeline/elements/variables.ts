import { z } from "zod";
import {
  elementKeyframeSchema,
  type Interpolation,
  isThemeToken,
  LIST_ITEM,
  LOOP_MODES,
  valueProblem,
} from "../../elements";
import { DATA_TYPE, DATA_TYPES, type DataType, VAR_NAME, type VarShape } from "./bindings";
import { type EasingLibrary, easingNameProblem } from "./easing";
import { resolveTokenValue, type TokenValues, unknownTokenMessage } from "./tokens";

/** A typed value on a composition that any element's property can bind to; keyframes animate it like a property. */
export const variableSchema = z.strictObject({
  type: z.enum(DATA_TYPES, {
    error: (issue) =>
      `unknown variable type ${JSON.stringify(issue.input)}: use one of ${DATA_TYPES.join(", ")}`,
  }),
  value: z.unknown(),
  keyframes: z.array(elementKeyframeSchema).min(1).optional(),
  loop: z.enum(LOOP_MODES).optional(),
});
export type Variable = z.infer<typeof variableSchema>;

export const varNameSchema = z
  .string()
  .regex(VAR_NAME, "a variable name is a camelCase word like count");

export const varsSchema = z.record(varNameSchema, variableSchema);
export type Vars = z.infer<typeof varsSchema>;
export type VarsInput = z.input<typeof varsSchema>;

/** How a variable moves between keyframes. */
export const VAR_INTERPOLATION: { readonly [K in DataType]: Interpolation } = {
  number: "number",
  text: "step",
  color: "color",
  list: "list",
};

const shapeOf = (type: DataType) => ({ type, item: LIST_ITEM.entry });

const variableProblem = (variable: Variable, value: unknown, tokens: TokenValues) => {
  if (variable.type === DATA_TYPE.color && isThemeToken(value)) {
    const resolved = resolveTokenValue(value, tokens);
    return resolved === undefined ? unknownTokenMessage(value.token, tokens) : undefined;
  }
  return valueProblem(shapeOf(variable.type), value);
};

type Problem = { path: string; message: string };

/** Each variable's value and keyframes against its type; paths point at the field to fix. */
export const varsProblems = (
  vars: Vars | undefined,
  path: string,
  options: { tokens: TokenValues; easings: EasingLibrary },
): Problem[] => {
  const problems: Problem[] = [];
  for (const [name, variable] of Object.entries(vars ?? {})) {
    const at = `${path}.${name}`;
    const add = (where: string, message: string) =>
      problems.push({ path: `${at}${where}`, message: `variable "${name}": ${message}` });
    const wrong = variableProblem(variable, variable.value, options.tokens);
    if (wrong) add(".value", `value ${wrong}`);
    const keys = variable.keyframes ?? [];
    keys.forEach((key, i) => {
      const previous = keys[i - 1];
      if (previous && key.frame <= previous.frame)
        add(`.keyframes.${i}.frame`, `keyframe ${i + 1} is not after the one before it`);
      const bad = variableProblem(variable, key.value, options.tokens);
      if (bad) add(`.keyframes.${i}.value`, `keyframe ${i + 1} ${bad}`);
      const easing =
        typeof key.easing === "string" && easingNameProblem(key.easing, options.easings);
      if (easing) add(`.keyframes.${i}.easing`, easing);
    });
    if (variable.loop && keys.length === 0) add(".loop", "repeats but has no keyframes");
  }
  return problems;
};

/** The variables as bindings type-check them. */
export const varShapes = (vars: Vars | undefined): ReadonlyMap<string, VarShape> =>
  new Map(Object.entries(vars ?? {}).map(([name, v]) => [name, { type: v.type, value: v.value }]));
