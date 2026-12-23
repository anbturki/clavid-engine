import { createContext, useContext } from "react";
import type { Timeline } from "../timeline";
import { assetFrameUrl, assetUrl, ROUTES, videoFrameUrl } from "./routes";

export const RENDER_MODES = ["capture", "preview"] as const;
export type RenderMode = (typeof RENDER_MODES)[number];

/** How clips find their media: capture reads frame-exact files from the render server, preview reads the host's media live. */
export type MediaResolver = {
  mode: RenderMode;
  playing: boolean;
  /** How fast the preview plays; media elements multiply their own rate by it. */
  speed: number;
  asset(id: string): string;
  videoFrame(clipId: string, frame: number): string;
  assetFrame(assetId: string, frame: number): string;
};

export const CAPTURE_MEDIA: MediaResolver = {
  mode: RENDER_MODES[0],
  playing: false,
  speed: 1,
  asset: assetUrl,
  videoFrame: videoFrameUrl,
  assetFrame: assetFrameUrl,
};

const isRemote = (src: string) => /^https?:\/\//.test(src);

/** `base`: the URL the host serves media under, empty for this origin. `allowRemote`: false where the page may only load our origin. */
export type PreviewMediaOptions = { base?: string; allowRemote?: boolean; speed?: number };

const BLOCKED = "";

/** Preview: asset ids map to the host's files by name (served at /media), remote sources load directly unless blocked. */
export const previewMedia = (
  timeline: Timeline,
  playing: boolean,
  options: PreviewMediaOptions = {},
): MediaResolver => ({
  mode: RENDER_MODES[1],
  playing,
  speed: options.speed ?? 1,
  asset: (id) => {
    const src = timeline.assets[id]?.src ?? "";
    if (!isRemote(src)) return `${options.base ?? ""}${ROUTES.media}/${encodeURIComponent(src)}`;
    if (options.allowRemote === false) return BLOCKED;
    return src;
  },
  videoFrame: videoFrameUrl,
  assetFrame: assetFrameUrl,
});

/** Assets a timeline loads from other sites. */
export const remoteAssetIds = (timeline: Timeline) =>
  Object.entries(timeline.assets).flatMap(([id, asset]) => (isRemote(asset.src) ? [id] : []));

const ANONYMOUS = "anonymous";
const isMediaRoute = (pathname: string) =>
  pathname === ROUTES.media || pathname.startsWith(`${ROUTES.media}/`);

// The host's /media route may redirect to another origin while its request URL still looks same-origin.
// Web Audio then taints the source silently: no error, just no sound.
/** Media from another origin must be fetched with CORS, or Web Audio hears silence from it. */
export const crossOriginFor = (src: string): typeof ANONYMOUS | undefined => {
  if (src === BLOCKED || typeof location === "undefined") return undefined;
  const { origin, pathname } = new URL(src, location.href);
  if (isMediaRoute(pathname)) return ANONYMOUS;
  return origin === location.origin ? undefined : ANONYMOUS;
};

export const MediaContext = createContext<MediaResolver>(CAPTURE_MEDIA);
export const useMedia = () => useContext(MediaContext);

/** The timeline's assets, so elements can look up the ids their settings hold. */
export const AssetsContext = createContext<Timeline["assets"]>({});
