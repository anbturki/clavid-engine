/** How an element is drawn. Adding one is a pure addition: a const entry here plus one renderer adapter. */
export const PRIMITIVES = ["group", "shape", "text", "media", "repeater"] as const;
export type Primitive = (typeof PRIMITIVES)[number];
export const PRIMITIVE: { readonly [K in Primitive]: K } = {
  group: "group",
  shape: "shape",
  text: "text",
  media: "media",
  repeater: "repeater",
};

/** The outlines a `shape` element can take. */
export const GEOMETRIES = ["box", "ellipse", "polygon", "path", "line"] as const;
export type Geometry = (typeof GEOMETRIES)[number];
export const GEOMETRY: { readonly [K in Geometry]: K } = {
  box: "box",
  ellipse: "ellipse",
  polygon: "polygon",
  path: "path",
  line: "line",
};

/** Plain names used in messages and tool descriptions. */
export const PRIMITIVE_LABELS: { readonly [K in Primitive]: string } = {
  group: "group",
  shape: "shape",
  text: "text",
  media: "picture or video",
  repeater: "repeater",
};

export const GEOMETRY_LABELS: { readonly [K in Geometry]: string } = {
  box: "box",
  ellipse: "ellipse or circle",
  polygon: "polygon or star",
  path: "drawn path",
  line: "line",
};

export const isPrimitive = (value: string): value is Primitive =>
  PRIMITIVES.some((p) => p === value);
export const isGeometry = (value: string): value is Geometry => GEOMETRIES.some((g) => g === value);
