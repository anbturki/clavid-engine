import { createContext, useContext } from "react";
import pkg from "../../package.json";
import { RENDER_MODES, type RenderMode, useMedia } from "./media-context";
import { TimeContext } from "./time";

const [CAPTURE, PREVIEW] = RENDER_MODES;

/** The Clavid engine's version; Remotion's `VERSION` reports its own package the same way. */
export const VERSION: string = pkg.version;

export type RemotionEnvironment = {
  isStudio: boolean;
  isRendering: boolean;
  isPlayer: boolean;
  isReadOnlyStudio: boolean;
  isClientSideRendering: boolean;
};

/** A host embeds the preview as a player, so preview reports `isPlayer`; Remotion Studio-only APIs do not exist here, so never `isStudio`. */
const environmentOf = (mode: RenderMode): RemotionEnvironment => ({
  isStudio: false,
  isRendering: mode === CAPTURE,
  isPlayer: mode === PREVIEW,
  isReadOnlyStudio: false,
  isClientSideRendering: false,
});

let pageMode: RenderMode = CAPTURE;
export const setPageMode = (mode: RenderMode) => {
  pageMode = mode;
};

export const getRemotionEnvironment = () => environmentOf(pageMode);
export const useRemotionEnvironment = () => environmentOf(useMedia().mode);

/** How much the preview scales the canvas to fit; 1 when rendering. */
export const ScaleContext = createContext(1);

type OutsideOption = { dontThrowIfOutsideOfRemotion?: boolean };

const useInsideEngine = (hook: string, options: OutsideOption) => {
  const inside = useContext(TimeContext) !== null;
  if (!inside && !options.dontThrowIfOutsideOfRemotion)
    throw new Error(`${hook}() was called outside the Clavid stage`);
};

export const useCurrentScale = (options: OutsideOption = {}) => {
  useInsideEngine("useCurrentScale", options);
  return useContext(ScaleContext);
};

/** `devicePixelRatio`: the browser's in preview, the render `scale` when capturing (the page's device scale factor). */
export const usePixelDensity = (options: OutsideOption = {}) => {
  useInsideEngine("usePixelDensity", options);
  return typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
};
