import type { Primitive } from "../../../timeline";
import type { PrimitiveAdapter } from "../port";
import { Group } from "./group";
import { Media } from "./media";
import { Repeater } from "./repeater";
import { Shape } from "./shape";
import { Text } from "./text";

export const PRIMITIVE_ADAPTERS: { readonly [K in Primitive]: PrimitiveAdapter } = {
  group: Group,
  shape: Shape,
  text: Text,
  media: Media,
  repeater: Repeater,
};
