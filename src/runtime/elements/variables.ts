import {
  type EasingLibrary,
  resolveTokenValue,
  type TokenValues,
  VAR_INTERPOLATION,
  type Variable,
  type Vars,
} from "../../timeline";
import { valueAt } from "./motion";

type Style = { tokens: TokenValues; easings: EasingLibrary };

const variableAt = (variable: Variable, frame: number, { tokens, easings }: Style) => {
  const resolve = (value: unknown) => resolveTokenValue(value, tokens);
  if (!variable.keyframes) return resolve(variable.value);
  return valueAt(variable.keyframes, frame, {
    interpolation: VAR_INTERPOLATION[variable.type],
    loop: variable.loop,
    easings,
    resolve,
  });
};

/** Every variable's value at `frame` of the composition. */
export const varValuesAt = (vars: Vars | undefined, frame: number, style: Style) =>
  Object.fromEntries(
    Object.entries(vars ?? {}).map(([name, variable]) => [
      name,
      variableAt(variable, frame, style),
    ]),
  );
