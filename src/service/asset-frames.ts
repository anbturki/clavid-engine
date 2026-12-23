import { mkdirSync } from "node:fs";
import path from "node:path";
import { resolveAsset } from "../render/assets";
import type { AssetFrames, MediaTools } from "../render/ports";
import type { Timeline } from "../timeline";

/** `window`: frames extracted per ffmpeg run (1 for a still); `width`: the widest a frame is drawn, in pixels. */
export type AssetFramesOptions = {
  timeline: Timeline;
  assetRoot: string;
  media: MediaTools;
  width: number;
  window: number;
  dir: string;
};

type Window = { dir: string; count: number };

/** Like Remotion's <OffthreadVideo>: frames come from ffmpeg outside the browser. Frame n is the source at n / fps; past the end the last frame holds. */
export const createAssetFrames = ({
  timeline,
  assetRoot,
  media,
  width,
  window,
  dir,
}: AssetFramesOptions): AssetFrames => {
  const windows = new Map<string, Promise<Window>>();
  const lastFrames = new Map<string, Promise<number>>();

  const extract = (assetId: string, input: string, start: number): Promise<Window> => {
    const key = `${assetId}\n${start}`;
    const cached = windows.get(key);
    if (cached) return cached;
    const target = path.join(dir, encodeURIComponent(assetId), String(start));
    mkdirSync(target, { recursive: true });
    const extracted = media
      .extractFrames({
        input,
        dir: target,
        trimStart: start / timeline.fps,
        seconds: window / timeline.fps,
        fps: timeline.fps,
        width,
      })
      .then((count) => ({ dir: target, count }));
    windows.set(key, extracted);
    return extracted;
  };

  const lastFrame = (assetId: string, input: string) => {
    const cached = lastFrames.get(assetId);
    if (cached) return cached;
    const last = media
      .probe(input)
      .then((info) => Math.max(0, Math.ceil(info.duration * timeline.fps) - 1));
    lastFrames.set(assetId, last);
    return last;
  };

  const frameFile = async (
    assetId: string,
    input: string,
    frame: number,
  ): Promise<string | undefined> => {
    const start = frame - (frame % window);
    const found = await extract(assetId, input, start);
    if (found.count > 0)
      return path.join(found.dir, `${Math.min(frame - start, found.count - 1)}.jpg`);
    if (frame === 0) return undefined;
    return frameFile(assetId, input, Math.min(frame - 1, await lastFrame(assetId, input)));
  };

  return {
    file: async (assetId, frame) => {
      if (!(assetId in timeline.assets)) return undefined;
      return frameFile(
        assetId,
        resolveAsset(timeline, assetRoot, assetId),
        Math.max(0, Math.floor(frame)),
      );
    },
  };
};
