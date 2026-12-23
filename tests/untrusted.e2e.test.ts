import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createEngine, type TimelineInput, validateTimeline } from "../src";

const E2E_TIMEOUT_MS = 60_000;
const dir = mkdtempSync(path.join(tmpdir(), "clavid-engine-untrusted-"));
const chromium = process.env.CLAVID_CHROMIUM;
const engine = createEngine({ chromium });
const locked = createEngine({ chromium }, { lockNetwork: true });

let hits = 0;
const privateServer = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: () => {
    hits++;
    return new Response("private");
  },
});
const privateUrl = `http://127.0.0.1:${privateServer.port}/secret`;

afterAll(async () => {
  await Promise.all([engine.close(), locked.close()]);
  privateServer.stop(true);
  rmSync(dir, { recursive: true, force: true });
});

type Clips = TimelineInput["tracks"][number]["clips"];
const timeline = (clips: Clips, rest: Partial<TimelineInput> = {}): TimelineInput => ({
  version: 1,
  width: 64,
  height: 64,
  fps: 30,
  durationInFrames: 30,
  tracks: [{ id: "t", clips }],
  ...rest,
});

test(
  "a clip id cannot place files outside the render's own folder",
  async () => {
    const escaped = path.join(dir, "escaped");
    const id = `${"../".repeat(20)}${escaped.slice(1)}`;
    const clip = { id, kind: "video", asset: "clip", start: 0, duration: 30 } as const;
    const png = await engine.still(
      timeline([clip], { assets: { clip: { src: "sample:clip.mp4" } } }),
      {
        assetRoot: dir,
        frame: 5,
      },
    );
    expect(png.length).toBeGreaterThan(0);
    expect(existsSync(escaped)).toBe(false);
  },
  E2E_TIMEOUT_MS,
);

test("a locked engine refuses remote media of every kind without requesting it", async () => {
  const looksLikeFonts = `http://fonts.googleapis.com\\@127.0.0.1:${privateServer.port}/secret`;
  const looksLikeSecureFonts = looksLikeFonts.replace("http:", "https:");
  const kinds = ["image", "video", "audio", "subtitle"] as const;
  const sources = [privateUrl, looksLikeFonts, looksLikeSecureFonts];
  for (const [kind, src] of kinds.flatMap((k) => sources.map((s) => [k, s] as const))) {
    const assets = { remote: { src } };
    const clip = { id: "c", kind, asset: "remote", start: 0, duration: 30 };
    const out = path.join(dir, "out.mp4");
    await expect(
      locked.render(timeline([clip], { assets }), { assetRoot: dir, out }),
    ).rejects.toThrow("remote media is not allowed");
  }
  expect(hits).toBe(0);
});

test("a background can be any colour or gradient but cannot load anything", () => {
  const solid = (color: string) =>
    validateTimeline(timeline([{ id: "c", kind: "solid", color, start: 0, duration: 30 }])).ok;
  for (const color of [
    `url(${privateUrl})`,
    `rgb(0,0,0) url(${privateUrl})`,
    `linear-gradient(red, blue), url(${privateUrl})`,
    `linear-gradient(red, blue), \\75rl(${privateUrl})`,
    `image-set("${privateUrl}" 1x)`,
    `color-mix(in srgb, red, blue), src("${privateUrl}")`,
  ]) {
    expect(solid(color)).toBe(false);
    expect(validateTimeline(timeline([], { background: color })).ok).toBe(false);
  }
  for (const color of [
    "#07090D",
    "red",
    "rgba(8, 13, 24, 0.72)",
    "oklch(70% 0.1 200)",
    "linear-gradient(135deg, #111 0%, rgb(20 30 40) 100%)",
    "linear-gradient(calc(45deg), red, blue), radial-gradient(circle at 50% 50%, #000, #fff)",
    "color-mix(in srgb, red, blue)",
  ])
    expect(solid(color)).toBe(true);
});
