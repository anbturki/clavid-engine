/** URL layout shared by the page and the local render server. */
export const ROUTES = {
  bundle: "/bundle",
  asset: "/asset",
  frames: "/frames",
  preview: "/preview",
  media: "/media",
  assetFrames: "/asset-frames",
} as const;

export const assetUrl = (assetId: string) => `${ROUTES.asset}/${encodeURIComponent(assetId)}`;
/** The asset id behind a capture-mode asset URL; undefined for any other URL. */
export const assetIdOfUrl = (url: string) =>
  url.startsWith(`${ROUTES.asset}/`)
    ? decodeURIComponent(url.slice(ROUTES.asset.length + 1))
    : undefined;
/** Frame `frame` of a video asset, counted at the timeline's fps from the start of the file. */
export const assetFrameUrl = (assetId: string, frame: number) =>
  `${ROUTES.assetFrames}/${encodeURIComponent(assetId)}/${frame}.jpg`;
export const videoFrameUrl = (clipId: string, frame: number) =>
  `${ROUTES.frames}/${encodeURIComponent(clipId)}/${frame}.jpg`;
