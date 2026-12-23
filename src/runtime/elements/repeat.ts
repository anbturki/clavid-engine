import { STAGGER_ORDER, STAGGER_ORDERS, unitStaggerIndex } from "../../timeline";
import type { Copy } from "./port";
import { listOf, numberOf, pointOf, type Settings, textOf } from "./settings";

const orderOf = (settings: Settings) => {
  const value = textOf(settings, "repeat-order");
  return STAGGER_ORDERS.find((order) => order === value) ?? STAGGER_ORDER.start;
};

/** A repeater's copies: one per item when it has items, else `count`, each `stagger` frames apart in the chosen order. */
export const copiesOf = (settings: Settings): Copy[] => {
  const items = listOf(settings, "repeat-items");
  const count = items.length || Math.max(0, Math.floor(numberOf(settings, "repeat-count") ?? 0));
  const stagger = numberOf(settings, "repeat-stagger") ?? 0;
  const order = orderOf(settings);
  const step = pointOf(settings, "repeat-offset") ?? { x: 0, y: 0 };
  return Array.from({ length: count }, (_, index) => ({
    index,
    item: items[index],
    delay: Math.round(unitStaggerIndex(index, count, order) * stagger),
    offset: { x: step.x * index, y: step.y * index },
  }));
};
