import { BIND_SOURCE, type BindSource, isBinding, isRecord, parseBinding } from "./binding";
import type { TimeScope } from "./time-sources";

/** What a binding can read at one frame: variable values, the clocks, the locale, and the item of a repeater's copy. */
export type BindingScope = TimeScope & {
  vars: Readonly<Record<string, unknown>>;
  locale: string;
  item?: unknown;
  index?: number;
};

const fieldOf = (item: unknown, field: string) =>
  isRecord(item) && Object.hasOwn(item, field) ? item[field] : undefined;

const sourceValue = (source: BindSource, scope: BindingScope): unknown => {
  switch (source.kind) {
    case BIND_SOURCE.var:
      return scope.vars[source.name];
    case BIND_SOURCE.time:
      return source.source.value(scope);
    case BIND_SOURCE.item:
      return source.field === undefined ? scope.item : fieldOf(scope.item, source.field);
    case BIND_SOURCE.index:
      return scope.index;
  }
};

/** A binding's value at this frame; undefined when it cannot give one (validation says why). */
export const evaluateBinding = (value: unknown, scope: BindingScope): unknown => {
  if (!isBinding(value)) return undefined;
  const parsed = parseBinding(value);
  if (!("binding" in parsed)) return undefined;
  const { source, steps } = parsed.binding;
  let current = sourceValue(source, scope);
  for (const step of steps) {
    if (current === undefined) return undefined;
    current = step.apply(current, { locale: scope.locale });
  }
  return current;
};
