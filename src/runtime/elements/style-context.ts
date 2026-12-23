import { createContext, useContext } from "react";
import {
  type EasingLibrary,
  PLATFORM_EASINGS,
  type TokenValues,
  tokenValues,
} from "../../timeline";

/** The theme's token values and the named easings keyframes may use. */
export type ElementStyle = { tokens: TokenValues; easings: EasingLibrary };

export const ElementStyleContext = createContext<ElementStyle>({
  tokens: tokenValues(),
  easings: PLATFORM_EASINGS,
});
export const useElementStyle = () => useContext(ElementStyleContext);
