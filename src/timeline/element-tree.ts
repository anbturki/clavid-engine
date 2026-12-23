import { PRIMITIVE, type Primitive } from "./elements";
import type { Element } from "./elements/schema";

/** Element types that hold other elements. */
export const CONTAINERS: readonly Primitive[] = [PRIMITIVE.group, PRIMITIVE.repeater];

/** Where an element sits: its parent (undefined at the top level), its index there, and the element. */
export type Located = { parent: Element | undefined; index: number; element: Element };

export const locate = (
  elements: readonly Element[],
  id: string,
  parent?: Element,
): Located | undefined => {
  for (const [index, element] of elements.entries()) {
    if (element.id === id) return { parent, index, element };
    const inner = locate(element.children ?? [], id, element);
    if (inner) return inner;
  }
  return undefined;
};

export const allElementIds = (elements: readonly Element[]): string[] =>
  elements.flatMap((e) => [e.id, ...allElementIds(e.children ?? [])]);

export const contains = (element: Element, id: string): boolean =>
  element.id === id || (element.children ?? []).some((child) => contains(child, id));

/** Rewrites the child list of `parentId` (the top level when undefined); every other branch is kept as is. */
export const mapChildren = (
  elements: readonly Element[],
  parentId: string | undefined,
  change: (children: readonly Element[]) => Element[],
): Element[] => {
  if (parentId === undefined) return change(elements);
  return elements.map((element) => {
    if (element.id === parentId) return { ...element, children: change(element.children ?? []) };
    if (!element.children) return element;
    return { ...element, children: mapChildren(element.children, parentId, change) };
  });
};

export const replaceElement = (elements: readonly Element[], next: Element): Element[] =>
  elements.map((element) => {
    if (element.id === next.id) return next;
    if (!element.children) return element;
    return { ...element, children: replaceElement(element.children, next) };
  });

export const removeElement = (elements: readonly Element[], id: string): Element[] =>
  elements.flatMap((element) => {
    if (element.id === id) return [];
    if (!element.children) return [element];
    return [{ ...element, children: removeElement(element.children, id) }];
  });

export const insertAt = <T>(list: readonly T[], index: number | undefined, item: T): T[] => {
  const next = [...list];
  next.splice(index ?? next.length, 0, item);
  return next;
};
