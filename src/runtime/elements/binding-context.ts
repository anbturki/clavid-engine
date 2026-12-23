import { createContext, useContext } from "react";
import type { BindingScope } from "../../timeline";

/** What bindings read besides the element's own clock: the composition's variables and clock, and a repeater copy's item. */
export type CompositionScope = Omit<BindingScope, "element">;

const DEFAULT_FPS = 30;

export const BindingContext = createContext<CompositionScope>({
  vars: {},
  composition: { frame: 0, duration: 1 },
  fps: DEFAULT_FPS,
  locale: "en",
});
export const useBindingScope = () => useContext(BindingContext);
