import {
  CONVERSION_KINDS,
  type Conversion,
  isConversionKind,
  parseConversion,
} from "./conversions";
import {
  isTimeSourceKind,
  parseTimeSource,
  TIME_SOURCE_KINDS,
  type TimeSource,
} from "./time-sources";

/** Where a binding reads its value: a composition variable, a clock, or the item and index of a repeater's copy. */
export const BIND_SOURCES = ["var", "time", "item", "index"] as const;
export type BindSourceKind = (typeof BIND_SOURCES)[number];
export const BIND_SOURCE: { readonly [K in BindSourceKind]: K } = {
  var: "var",
  time: "time",
  item: "item",
  index: "index",
};

export type BindSource =
  | { kind: typeof BIND_SOURCE.var; name: string }
  | { kind: typeof BIND_SOURCE.time; source: TimeSource }
  | { kind: typeof BIND_SOURCE.item; field: string | undefined }
  | { kind: typeof BIND_SOURCE.index };

export type Binding = { source: BindSource; steps: Conversion[] };

/** Where in the binding a problem is: "" the binding as a whole, ".bind", ".via.2". */
export type BindingIssue = { at: string; message: string };

export const VAR_NAME = /^[a-z][a-zA-Z0-9]*$/;
const FIELD_NAME = /^[a-zA-Z][a-zA-Z0-9]*$/;
export const MAX_CONVERSIONS = 20;

type Record_ = Record<string, unknown>;
export const isRecord = (value: unknown): value is Record_ =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A property value that reads from a variable, a clock or a repeater's item instead of holding a value itself. */
export const isBinding = (value: unknown): value is Record_ =>
  isRecord(value) && Object.hasOwn(value, "bind");

const SOURCE_FORMS =
  'a variable name like "count", { "time": "progress" }, { "item": "title" }, { "item": true } or { "index": true }';

const onlyKey = (value: Record_, key: string) =>
  Object.keys(value).length === 1 && Object.hasOwn(value, key);

const parseSource = (raw: unknown): BindSource | string => {
  if (typeof raw === "string") {
    if (VAR_NAME.test(raw)) return { kind: BIND_SOURCE.var, name: raw };
    return `"${raw}" is not a variable name: names are camelCase words like count`;
  }
  if (!isRecord(raw)) return `bind must be ${SOURCE_FORMS}`;
  if (Object.hasOwn(raw, "time")) {
    const kind = raw.time;
    if (!isTimeSourceKind(kind))
      return `${JSON.stringify(kind)} is not a time source. Use one of: ${TIME_SOURCE_KINDS.join(", ")}`;
    const source = parseTimeSource(kind, raw);
    return typeof source === "string" ? source : { kind: BIND_SOURCE.time, source };
  }
  if (onlyKey(raw, "item")) {
    if (raw.item === true) return { kind: BIND_SOURCE.item, field: undefined };
    if (typeof raw.item === "string" && FIELD_NAME.test(raw.item))
      return { kind: BIND_SOURCE.item, field: raw.item };
    return 'item must be true for the whole item, or a field name like "title"';
  }
  if (onlyKey(raw, "index") && raw.index === true) return { kind: BIND_SOURCE.index };
  return `bind must be ${SOURCE_FORMS}`;
};

const parseStep = (raw: unknown): Conversion | string => {
  const keys = isRecord(raw) ? Object.keys(raw) : [];
  const [kind] = keys;
  if (!isRecord(raw) || keys.length !== 1 || kind === undefined)
    return `each conversion is one setting like { "round": 0 }. The conversions are: ${CONVERSION_KINDS.join(", ")}`;
  if (!isConversionKind(kind))
    return `"${kind}" is not a conversion. Use one of: ${CONVERSION_KINDS.join(", ")}`;
  return parseConversion(kind, raw[kind]);
};

export type ParsedBinding = { binding: Binding; issues: [] } | { issues: BindingIssue[] };

const parse = (value: Record_): ParsedBinding => {
  const issues: BindingIssue[] = [];
  const extra = Object.keys(value).filter((key) => key !== "bind" && key !== "via");
  if (extra.length)
    issues.push({
      at: "",
      message: `a binding has only "bind" and "via", not ${extra.join(", ")}`,
    });
  const source = parseSource(value.bind);
  if (typeof source === "string") issues.push({ at: ".bind", message: source });
  const via = value.via ?? [];
  if (!Array.isArray(via) || via.length > MAX_CONVERSIONS) {
    issues.push({
      at: ".via",
      message: `via must be a list of at most ${MAX_CONVERSIONS} conversions`,
    });
    return { issues };
  }
  const steps: Conversion[] = [];
  via.forEach((raw, i) => {
    const step = parseStep(raw);
    if (typeof step === "string") issues.push({ at: `.via.${i}`, message: step });
    else steps.push(step);
  });
  if (issues.length || typeof source === "string") return { issues };
  return { binding: { source, steps }, issues: [] };
};

const parsed = new WeakMap<object, ParsedBinding>();

/** Parses a binding once per stored object, so a render reads it on every frame for free. */
export const parseBinding = (value: Record_): ParsedBinding => {
  const known = parsed.get(value);
  if (known) return known;
  const result = parse(value);
  parsed.set(value, result);
  return result;
};
