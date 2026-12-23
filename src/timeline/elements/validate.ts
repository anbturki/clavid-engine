import { LAYOUT_MODE, PIN, PLACEMENT } from "../../elements";
import { ASSET_TARGET } from "./allowlist";
import { type BindingTypes, bindingProblems, isBinding } from "./bindings";
import { type Catalogue, findProperty, propertiesFor } from "./catalogue";
import type { EasingLibrary } from "./easing";
import { isSizeKey, SIZE_KEYS } from "./overrides";
import { PLATFORM_EASINGS } from "./platform-style";
import { GEOMETRY_LABELS, PRIMITIVE, PRIMITIVE_LABELS, type Primitive } from "./primitives";
import type { Element } from "./schema";
import { type TokenValues, tokenValues } from "./tokens";
import { type ElementWords, motionProblems, settingValueProblem } from "./validate-motion";
import { type Vars, varShapes } from "./variables";

export type ElementProblem = { path: string; message: string };
export type ElementChecks = { errors: ElementProblem[]; warnings: ElementProblem[] };

const CONTAINERS: readonly Primitive[] = [PRIMITIVE.group, PRIMITIVE.repeater];

type Context = {
  catalogue: Catalogue;
  assets: Record<string, unknown>;
  tokens: TokenValues;
  easings: EasingLibrary;
  ids: Set<string>;
  checks: ElementChecks;
  types: BindingTypes;
  /** The parent lays its children out in a row or column. */
  flowParent: boolean;
};

const describe = (element: Element) => `${PRIMITIVE_LABELS[element.primitive]} "${element.name}"`;

const kindWords = (element: Element) =>
  element.geometry
    ? `a ${GEOMETRY_LABELS[element.geometry]} shape`
    : `a ${PRIMITIVE_LABELS[element.primitive]}`;

const settingNames = (element: Element, catalogue: Catalogue) =>
  [
    ...new Set(propertiesFor(catalogue, element.primitive, element.geometry).map((s) => s.name)),
  ].join(", ");

const wordsFor = (element: Element, { catalogue }: Context): ElementWords => ({
  who: describe(element),
  kind: kindWords(element),
  settings: settingNames(element, catalogue),
});

type Props = Readonly<Record<string, unknown>>;

const valueProblems = (element: Element, props: Props, path: string, context: Context) => {
  const { catalogue, assets, tokens, checks, types } = context;
  for (const [name, value] of Object.entries(props)) {
    const at = `${path}.${name}`;
    const def = findProperty(catalogue, name, element.primitive, element.geometry);
    if (!def) {
      checks.errors.push({
        path: at,
        message: `${describe(element)}: "${name}" is not a setting of ${kindWords(element)}. Its settings are: ${settingNames(element, catalogue)}`,
      });
      continue;
    }
    const said = `${describe(element)}: ${def.label} (${name})`;
    if (isBinding(value)) {
      for (const issue of bindingProblems(def, value, types))
        checks.errors.push({ path: `${at}${issue.at}`, message: `${said} ${issue.message}` });
      continue;
    }
    const problem = settingValueProblem(def, value, tokens);
    if (problem) {
      checks.errors.push({ path: at, message: `${said} ${problem}` });
      continue;
    }
    if (def.target === ASSET_TARGET && typeof value === "string" && !(value in assets))
      checks.errors.push({
        path: at,
        message: `${describe(element)}: asset "${value}" is not in this video's assets`,
      });
  }
};

const overrideProblems = (element: Element, path: string, context: Context) => {
  for (const [size, props] of Object.entries(element.overrides ?? {})) {
    const at = `${path}.overrides.${size}`;
    if (isSizeKey(size)) valueProblems(element, props, at, context);
    else
      context.checks.errors.push({
        path: at,
        message: `${describe(element)}: "${size}" is not a video size. Use one of: ${SIZE_KEYS.join(", ")}`,
      });
  }
};

const layoutWarnings = (element: Element, path: string, context: Context) => {
  const { props } = element;
  const inFlow = context.flowParent && props.placement !== PLACEMENT.absolute;
  if (inFlow && props.pin !== undefined && props.pin !== PIN.none)
    context.checks.warnings.push({
      path: `${path}.props.pin`,
      message: `${describe(element)} is placed by its parent's row or column, so its pin does nothing: set placement to absolute to pin it`,
    });
};

/** The items a repeater's copies read, when they can be known before rendering. */
const repeaterItems = (element: Element, types: BindingTypes): readonly unknown[] | undefined => {
  const items = element.props.items;
  if (Array.isArray(items)) return items;
  if (!isBinding(items) || typeof items.bind !== "string") return undefined;
  const shape = types.vars.get(items.bind);
  return Array.isArray(shape?.value) ? shape.value : undefined;
};

const childContext = (element: Element, context: Context): Context => {
  if (element.primitive === PRIMITIVE.repeater)
    return {
      ...context,
      types: { ...context.types, repeater: { items: repeaterItems(element, context.types) } },
    };
  const layout = element.props.layout;
  return { ...context, flowParent: layout !== undefined && layout !== LAYOUT_MODE.none };
};

const shapeProblems = (element: Element, path: string, { checks }: Context) => {
  const isShape = element.primitive === PRIMITIVE.shape;
  if (isShape && !element.geometry)
    checks.errors.push({
      path: `${path}.geometry`,
      message: `${describe(element)} needs a geometry: ${Object.keys(GEOMETRY_LABELS).join(", ")}`,
    });
  if (!isShape && element.geometry)
    checks.errors.push({
      path: `${path}.geometry`,
      message: `${describe(element)}: only shapes have a geometry`,
    });
  if (element.primitive === PRIMITIVE.media && element.props.asset === undefined)
    checks.errors.push({
      path: `${path}.props.asset`,
      message: `${describe(element)} needs an asset: the id of a picture or video in this video's assets`,
    });
  if (element.children?.length && !CONTAINERS.includes(element.primitive))
    checks.errors.push({
      path: `${path}.children`,
      message: `${describe(element)} cannot hold other elements: put them together in a group`,
    });
};

const timingWarning = (element: Element, path: string, span: number, { checks }: Context) => {
  const start = element.start ?? 0;
  const end = start + (element.duration ?? 0);
  if (start >= span || end > span)
    checks.warnings.push({
      path,
      message: `${describe(element)} runs past its parent, which lasts ${span} frames`,
    });
};

const walk = (elements: readonly Element[], path: string, span: number, context: Context) => {
  elements.forEach((element, i) => {
    const at = `${path}.${i}`;
    if (context.ids.has(element.id))
      context.checks.errors.push({
        path: `${at}.id`,
        message: `element id "${element.id}" is used twice in this composition`,
      });
    context.ids.add(element.id);
    shapeProblems(element, at, context);
    valueProblems(element, element.props, `${at}.props`, context);
    overrideProblems(element, at, context);
    layoutWarnings(element, at, context);
    timingWarning(element, at, span, context);
    const start = element.start ?? 0;
    const own = element.duration ?? Math.max(1, span - start);
    motionProblems(element, at, own, wordsFor(element, context), {
      ...context,
      errors: context.checks.errors,
      warnings: context.checks.warnings,
    });
    if (element.children)
      walk(element.children, `${at}.children`, own, childContext(element, context));
  });
};

/** Walks a composition's element tree against the property catalogue; paths point at the exact field to fix. */
export const elementProblems = (
  elements: readonly Element[],
  options: {
    path: string;
    duration: number;
    catalogue: Catalogue;
    assets: Record<string, unknown>;
    tokens?: TokenValues;
    easings?: EasingLibrary;
    vars?: Vars;
  },
): ElementChecks => {
  const checks: ElementChecks = { errors: [], warnings: [] };
  walk(elements, options.path, options.duration, {
    catalogue: options.catalogue,
    assets: options.assets,
    tokens: options.tokens ?? tokenValues(),
    easings: options.easings ?? PLATFORM_EASINGS,
    ids: new Set(),
    checks,
    types: { vars: varShapes(options.vars) },
    flowParent: false,
  });
  return checks;
};
