import { CONTAINERS } from "./element-tree";
import {
  type Catalogue,
  GEOMETRIES,
  GEOMETRY_LABELS,
  PLATFORM_CATALOGUE,
  PRIMITIVE,
  PRIMITIVE_LABELS,
  PRIMITIVES,
  type PropertyDefinition,
  VALUE_TYPE,
  type ValueRange,
} from "./elements";

const rangeText = (def: PropertyDefinition): string | undefined => {
  const range: ValueRange | undefined = def.range;
  if (def.type === VALUE_TYPE.choice) return `one of ${range?.options?.join("|")}`;
  if (def.type === VALUE_TYPE.list) return `list of ${def.item ?? VALUE_TYPE.number}`;
  if (def.type === VALUE_TYPE.text && range?.max !== undefined)
    return `up to ${range.max} characters`;
  if (range?.min !== undefined && range.max !== undefined) return `${range.min} to ${range.max}`;
  return undefined;
};

const appliesTo = (def: PropertyDefinition) => {
  if (def.primitives.length === PRIMITIVES.length && !def.geometries) return "every element";
  const kinds = def.primitives.join(", ");
  return def.geometries ? `${kinds} (${def.geometries.join(", ")})` : kinds;
};

/** Every element type, shape outline and setting, grouped the way the catalogue groups them, in plain words. */
export const elementKinds = (catalogue: Catalogue = PLATFORM_CATALOGUE) => ({
  primitives: PRIMITIVES.map((name) => ({
    name,
    label: PRIMITIVE_LABELS[name],
    holdsElements: CONTAINERS.includes(name),
    needsGeometry: name === PRIMITIVE.shape,
  })),
  geometries: GEOMETRIES.map((name) => ({ name, label: GEOMETRY_LABELS[name] })),
  groups: catalogue.groups.map((group) => ({
    name: group.name,
    label: group.label,
    properties: catalogue.properties
      .filter((def) => def.group === group.name)
      .map((def) => ({
        name: def.name,
        label: def.label,
        type: def.type,
        item: def.item,
        range: def.range,
        default: def.default,
        animatable: def.animatable,
        primitives: def.primitives,
        geometries: def.geometries,
        help: def.help,
      })),
  })),
});

const isEmptyDefault = (value: unknown) =>
  value === undefined || value === "" || (Array.isArray(value) && value.length === 0);

const propertyLine = (def: PropertyDefinition) => {
  const range = rangeText(def);
  const shape = range ? `${def.type}, ${range}` : def.type;
  const fallback = isEmptyDefault(def.default) ? "" : `, default ${JSON.stringify(def.default)}`;
  const help = def.help ? ` ${def.help}` : "";
  return `${def.name}: ${def.label} (${shape}${fallback}; ${appliesTo(def)})${help}`;
};

/** The same vocabulary as one compact text, for tool descriptions: an agent sees every choice before calling. */
export const elementVocabulary = (catalogue: Catalogue = PLATFORM_CATALOGUE) => {
  const primitives = PRIMITIVES.map((name) => {
    const holds = CONTAINERS.includes(name) ? ", holds other elements in children" : "";
    const outline = name === PRIMITIVE.shape ? ", needs a geometry" : "";
    return `${name} (${PRIMITIVE_LABELS[name]}${holds}${outline})`;
  }).join("; ");
  const geometries = GEOMETRIES.map((name) => `${name} (${GEOMETRY_LABELS[name]})`).join("; ");
  const groups = catalogue.groups.map((group) => {
    const lines = catalogue.properties.filter((def) => def.group === group.name).map(propertyLine);
    return `${group.label}: ${lines.join("; ")}`;
  });
  return [
    `Element types (primitive): ${primitives}.`,
    `Shape outlines (geometry): ${geometries}.`,
    'Values: color "#1D4ED8"; paint is a color or { "gradient": "linear", "angle": 90, "stops": [{ "color": "#000", "at": 0 }, { "color": "#fff", "at": 1 }] }; point { "x": 0, "y": 0 }; toggle true or false; times are frames relative to the parent.',
    "Settings (props) by group, as name: label (type, range; which elements):",
    ...groups,
  ].join("\n");
};
