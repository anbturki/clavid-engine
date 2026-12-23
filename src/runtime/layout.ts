import { createContext, useContext } from "react";
import { layoutOf } from "../timeline/aspects";
import type { SafeArea } from "../timeline/safe-areas";
import { useVideoConfig } from "./time";

export const SafeAreaContext = createContext<SafeArea | undefined>(undefined);

/** The canvas's layout for the clip being drawn, with the timeline's safe area. */
export const useLayout = () => {
  const { width, height } = useVideoConfig();
  return layoutOf(width, height, useContext(SafeAreaContext));
};
