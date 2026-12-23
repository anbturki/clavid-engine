import type { Geometry } from "../../../timeline";
import { box } from "./box";
import { ellipse } from "./ellipse";
import { line } from "./line";
import { path } from "./path";
import { polygon } from "./polygon";
import type { GeometryAdapter } from "./port";

export const GEOMETRY_ADAPTERS: { readonly [K in Geometry]: GeometryAdapter } = {
  box,
  ellipse,
  polygon,
  path,
  line,
};

export type { GeometryAdapter, Outline, Size } from "./port";
