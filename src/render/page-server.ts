import path from "node:path";
import { ROUTES } from "../runtime/routes";
import type { Timeline } from "../timeline";
import { inside, isRemote, resolveAssetFile } from "./assets";
import type { AssetFrames, Bundle } from "./ports";

export type PageServer = { url: string; stop(): void };

export type PageServerOptions = {
  bundle: Bundle;
  timeline: Timeline;
  /** Where relative asset paths resolve. */
  assetRoot: string;
  /** Pre-extracted frames per video clip id: `<dir>/<n>.jpg` for n in [0, count). */
  frameDirs?: ReadonlyMap<string, { dir: string; count: number }>;
  /** Frames of video assets that elements show, extracted on request. */
  assetFrames?: AssetFrames;
};

const NOT_FOUND = () => new Response("not found", { status: 404 });

const fileOr404 = (file: string | undefined) => (file ? new Response(Bun.file(file)) : NOT_FOUND());

/** Loopback server for one render: the bundle, the timeline's assets by id and extracted video frames. Nothing else is reachable. */
export const startPageServer = ({
  bundle,
  timeline,
  assetRoot,
  frameDirs = new Map(),
  assetFrames,
}: PageServerOptions): PageServer => {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (request) => {
      const { pathname } = new URL(request.url);
      const [, area = "", ...rest] = pathname.split("/");
      const tail = decodeURIComponent(rest.join("/"));
      if (pathname === "/") return new Response(Bun.file(path.join(bundle.dir, "index.html")));
      if (`/${area}` === ROUTES.bundle) {
        const file = inside(bundle.dir, tail);
        return file ? new Response(Bun.file(file)) : NOT_FOUND();
      }
      if (`/${area}` === ROUTES.asset) {
        const asset = timeline.assets[tail];
        if (!asset) return NOT_FOUND();
        if (isRemote(asset.src)) return Response.redirect(asset.src, 302);
        return fileOr404(resolveAssetFile(assetRoot, asset.src));
      }
      if (`/${area}` === ROUTES.assetFrames && assetFrames) {
        const [assetId = "", frameFile = ""] = rest.map(decodeURIComponent);
        return fileOr404(await assetFrames.file(assetId, Number.parseInt(frameFile, 10) || 0));
      }
      if (`/${area}` === ROUTES.frames) {
        const [clipId = "", frameFile = ""] = rest.map(decodeURIComponent);
        const frames = frameDirs.get(clipId);
        if (!frames) return NOT_FOUND();
        // Past the end of a short source the last extracted frame holds.
        const index = Math.min(Number.parseInt(frameFile, 10), frames.count - 1);
        const file = inside(frames.dir, `${index}.jpg`);
        return file ? new Response(Bun.file(file)) : NOT_FOUND();
      }
      return NOT_FOUND();
    },
  });
  return { url: `http://127.0.0.1:${server.port}/`, stop: () => server.stop(true) };
};
