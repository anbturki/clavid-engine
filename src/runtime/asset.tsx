import { useContext } from "react";
import { ASSET_KINDS, type AssetKind } from "../timeline/fields";
import { AssetsContext, useMedia } from "./media-context";

const [IMAGE, VIDEO, AUDIO] = ASSET_KINDS;
const EXTENSION_KINDS: Record<string, AssetKind> = {
  jpg: IMAGE,
  jpeg: IMAGE,
  png: IMAGE,
  gif: IMAGE,
  webp: IMAGE,
  avif: IMAGE,
  bmp: IMAGE,
  svg: IMAGE,
  mp4: VIDEO,
  m4v: VIDEO,
  mov: VIDEO,
  webm: VIDEO,
  mkv: VIDEO,
  mp3: AUDIO,
  wav: AUDIO,
  m4a: AUDIO,
  aac: AUDIO,
  ogg: AUDIO,
  oga: AUDIO,
  opus: AUDIO,
  flac: AUDIO,
};

/** What the file name says the asset is; undefined for an unknown extension. */
export const assetKindOf = (source: string): AssetKind | undefined => {
  const extension = source.split(/[?#]/)[0]?.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSION_KINDS[extension];
};

/** `src` loads the asset in this page (pass it to Img or OffthreadVideo); `kind` comes from its file name. */
export type AssetRef = { id: string; src: string; kind?: AssetKind };

/** Resolves an asset id from the timeline (a zAsset prop) to a URL the page can load. */
export const useAsset = (id: string): AssetRef => {
  const asset = useContext(AssetsContext)[id];
  const media = useMedia();
  if (!asset) throw new Error(`unknown asset "${id}": add it to the timeline's assets`);
  return { id, src: media.asset(id), kind: assetKindOf(asset.src) };
};
