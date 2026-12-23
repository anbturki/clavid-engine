import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { isSampleMedia, sampleNameOf, type Timeline } from "../timeline";

export const isRemote = (src: string) => /^https?:\/\//.test(src);

/** The engine's sample media, which `sample:<name>` asset sources name. */
export const SAMPLES_DIR = path.resolve(import.meta.dir, "../../samples");

/** A file under `root`, or undefined when the path escapes it or does not exist. */
export const inside = (root: string, relative: string) => {
  const base = path.resolve(root);
  const file = path.resolve(base, relative);
  if (file !== base && !file.startsWith(base + path.sep)) return undefined;
  return existsSync(file) && statSync(file).isFile() ? file : undefined;
};

/** A sample's file for a `sample:<name>` source, else undefined. */
export const sampleFile = (src: string) => {
  const name = sampleNameOf(src);
  return name !== undefined && isSampleMedia(name) ? inside(SAMPLES_DIR, name) : undefined;
};

/** Where an asset `src` reads from: a remote URL as is, an engine sample, or a file under `assetRoot`. */
export const resolveAssetFile = (assetRoot: string, src: string): string | undefined => {
  if (isRemote(src)) return src;
  if (sampleNameOf(src) !== undefined) return sampleFile(src);
  return inside(assetRoot, src);
};

/** An asset's absolute path or URL; throws when the id is unknown or the file is missing or outside the asset root. */
export const resolveAsset = (timeline: Timeline, assetRoot: string, id: string): string => {
  const asset = timeline.assets[id];
  if (!asset) throw new Error(`unknown asset "${id}"`);
  const file = resolveAssetFile(assetRoot, asset.src);
  if (!file) throw new Error(`asset "${id}" not found under the asset root: ${asset.src}`);
  return file;
};

/** Local files a timeline reads: every asset source that is not a URL or an engine sample. */
export const storedAssetNames = (timeline: Timeline): string[] =>
  Object.values(timeline.assets)
    .map((asset) => asset.src)
    .filter((src) => !isRemote(src) && sampleNameOf(src) === undefined);
