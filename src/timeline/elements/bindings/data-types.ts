import { isColor, VALUE_TYPE, type ValueType } from "../../../elements";

/** What a variable holds, and what flows through a binding from its source through each conversion. */
export const DATA_TYPES = [
  VALUE_TYPE.number,
  VALUE_TYPE.text,
  VALUE_TYPE.color,
  VALUE_TYPE.list,
] as const;
export type DataType = (typeof DATA_TYPES)[number];
export const DATA_TYPE: { readonly [K in DataType]: K } = {
  number: "number",
  text: "text",
  color: "color",
  list: "list",
};

const { number, text, color, list } = DATA_TYPE;

/** A colour is also text, so an item like "Red" can be shown as a word or used as a colour. */
const TAKES: { readonly [K in ValueType]: readonly DataType[] } = {
  number: [number],
  color: [color],
  point: [],
  paint: [color],
  list: [list],
  text: [text, color],
  choice: [text, color],
  toggle: [],
};

export const settingTakes = (setting: ValueType, data: DataType) => TAKES[setting].includes(data);

export const takesWords = (accepts: readonly DataType[]) =>
  accepts.map((type) => (type === number ? "a number" : type)).join(" or ");

export const dataWords = (type: DataType) => (type === number ? "a number" : type);

/** The type of a plain value as data; strings that are all colours count as colours. */
export const dataTypeOf = (values: readonly unknown[]): DataType | undefined => {
  if (values.length === 0) return undefined;
  if (values.every((v) => typeof v === "number" && Number.isFinite(v))) return number;
  if (values.every(Array.isArray)) return list;
  if (!values.every((v) => typeof v === "string")) return undefined;
  return values.every(isColor) ? color : text;
};
