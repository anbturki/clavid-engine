import { CONVERSION_KINDS, CONVERSIONS } from "./conversions";
import { DATA_TYPES } from "./data-types";
import { TIME_SOURCE_KINDS, TIME_SOURCES } from "./time-sources";

/** Variables, bindings, conversions and time sources in one text, for tool descriptions. */
export const bindingVocabulary = () =>
  [
    `Variables (composition vars): { "name": { "type": ${DATA_TYPES.join("|")}, "value": ..., "keyframes"?: [{ "frame", "value", "easing"? }], "loop"?: none|loop|ping-pong } }.`,
    'Any setting may be a binding instead of a value: { "bind": "name" | { "time": ... } | { "item": "field" } | { "item": true } | { "index": true }, "via": [conversions, applied in order] }. item and index exist inside a repeater\'s copies.',
    `Time sources: ${TIME_SOURCE_KINDS.map((k) => TIME_SOURCES[k].example).join("; ")}; "of" is element (default) or composition.`,
    `Conversions: ${CONVERSION_KINDS.map((k) => CONVERSIONS[k].example).join("; ")}.`,
    'Per size: "overrides": { "9:16": { settings }, "portrait": { settings } }; the aspect wins over the orientation.',
  ].join("\n");
