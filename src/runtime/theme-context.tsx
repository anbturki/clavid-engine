import { createContext, useContext } from "react";
import { DEFAULT_THEME, type Theme } from "../timeline/theme-tokens";

export const ThemeContext = createContext<Theme>(DEFAULT_THEME);

/** The timeline's brand tokens (colours, fonts, radius, motion speed) with defaults filled in; blocks read these instead of hard-coding a brand. */
export const useTheme = () => useContext(ThemeContext);
