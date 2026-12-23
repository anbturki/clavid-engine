import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createEngine, RenderCancelled, type TimelineInput } from "../src";

const E2E_TIMEOUT_MS = 180_000;
const dir = mkdtempSync(path.join(tmpdir(), "clavid-engine-e2e-"));
const engine = createEngine({ chromium: process.env.CLAVID_CHROMIUM });

const sh = async (cmd: string[]) => {
  const p = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([
    new Response(p.stdout).text(),
    new Response(p.stderr).text(),
    p.exited,
  ]);
  if (code !== 0) throw new Error(`${cmd[0]} failed: ${err}`);
  return out + err;
};

const pixel = async (file: string, x: number, y: number) => {
  const p = Bun.spawn(
    [
      "ffmpeg",
      "-v",
      "error",
      "-i",
      file,
      "-vf",
      `crop=1:1:${x}:${y},format=rgb24`,
      "-f",
      "rawvideo",
      "-",
    ],
    { stdout: "pipe" },
  );
  return [...new Uint8Array(await new Response(p.stdout).arrayBuffer())];
};

beforeAll(async () => {
  await sh([
    "ffmpeg",
    "-v",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=640x360:rate=30:duration=3",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    path.join(dir, "clip.mp4"),
  ]);
  await sh([
    "ffmpeg",
    "-v",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "aevalsrc='if(lt(mod(t,1),0.1),sin(2*PI*880*t),0)':d=2:s=48000",
    path.join(dir, "beeps.wav"),
  ]);
  writeFileSync(path.join(dir, "subs.srt"), "1\n00:00:00,000 --> 00:00:01,000\nHello\n");
}, E2E_TIMEOUT_MS);

afterAll(async () => {
  await engine.close();
  rmSync(dir, { recursive: true, force: true });
});

const timeline: TimelineInput = {
  version: 1,
  width: 640,
  height: 360,
  fps: 30,
  durationInFrames: 60,
  background: "#000000",
  assets: { clip: { src: "clip.mp4" }, beeps: { src: "beeps.wav" }, subs: { src: "subs.srt" } },
  tracks: [
    { id: "bg", clips: [{ id: "red", kind: "solid", color: "#ff0000", start: 0, duration: 30 }] },
    {
      id: "v",
      clips: [{ id: "video", kind: "video", asset: "clip", start: 30, duration: 30, muted: true }],
    },
    { id: "s", clips: [{ id: "cc", kind: "subtitle", asset: "subs", start: 0, duration: 60 }] },
    { id: "a", clips: [{ id: "beep", kind: "audio", asset: "beeps", start: 15, duration: 45 }] },
  ],
};

test(
  "a still draws the clips active at that frame",
  async () => {
    const png = await engine.still(timeline, { assetRoot: dir, frame: 5 });
    const file = path.join(dir, "still.png");
    writeFileSync(file, png);
    expect(await pixel(file, 5, 5)).toEqual([255, 0, 0]);
  },
  E2E_TIMEOUT_MS,
);

test(
  "a render has exact video and audio lengths and audio lands on its frame",
  async () => {
    const out = path.join(dir, "out.mp4");
    const result = await engine.render(timeline, { assetRoot: dir, out });
    expect(result.frames).toBe(60);
    const streams = await sh([
      "ffprobe",
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,duration,start_time",
      "-of",
      "csv=p=0",
      out,
    ]);
    expect(streams.trim().split("\n").sort()).toEqual([
      "audio,0.000000,2.000000",
      "video,0.000000,2.000000",
    ]);
    const log = await sh([
      "ffmpeg",
      "-i",
      out,
      "-af",
      "bandpass=f=880:width_type=q:w=30,silencedetect=n=-45dB:d=0.3",
      "-f",
      "null",
      "-",
    ]);
    const onsets = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
    expect(onsets[0]).toBeCloseTo(0.5, 2);
    expect(onsets[1]).toBeCloseTo(1.5, 2);
  },
  E2E_TIMEOUT_MS,
);

test("an invalid timeline is refused before anything renders", async () => {
  expect(
    engine.render({ ...timeline, fps: 0 }, { assetRoot: dir, out: path.join(dir, "x.mp4") }),
  ).rejects.toThrow("invalid timeline");
});

test(
  "cancelling stops the render and leaves no output",
  async () => {
    const out = path.join(dir, "cancelled.mp4");
    const controller = new AbortController();
    const render = engine.render(timeline, {
      assetRoot: dir,
      out,
      concurrency: 2,
      signal: controller.signal,
      onProgress: (done) => {
        if (done === 10) controller.abort();
      },
    });
    expect(render).rejects.toBeInstanceOf(RenderCancelled);
    await render.catch(() => undefined);
    expect(existsSync(out)).toBe(false);
  },
  E2E_TIMEOUT_MS,
);

test(
  "parts rendered across two runs join into the same export as one render",
  async () => {
    const plan = engine.planParts(timeline, { partFrames: 20 });
    expect(plan.parts.map((part) => [part.from, part.to])).toEqual([
      [0, 20],
      [20, 40],
      [40, 60],
    ]);
    const fileOf = (index: number) => path.join(dir, `resume-part-${index}`);
    const finished: number[] = [];
    const run = (indexes: number[]) =>
      engine.renderParts(timeline, {
        assetRoot: dir,
        parts: plan.parts.filter((part) => indexes.includes(part.index)),
        fileOf,
        concurrency: 2,
        onPart: (part) => {
          finished.push(part.index);
        },
      });
    await run([0]);
    await run([1, 2]);
    expect(finished.sort()).toEqual([0, 1, 2]);

    const out = path.join(dir, "resumed.mp4");
    await engine.joinParts(timeline, {
      assetRoot: dir,
      files: plan.parts.map((part) => fileOf(part.index)),
      out,
    });
    const kinds = await sh([
      "ffprobe",
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type",
      "-of",
      "csv=p=0",
      out,
    ]);
    expect(kinds.trim().split("\n").sort()).toEqual(["audio", "video"]);
    const frames = await sh([
      "ffprobe",
      "-v",
      "error",
      "-select_streams",
      "v",
      "-count_frames",
      "-show_entries",
      "stream=nb_read_frames",
      "-of",
      "csv=p=0",
      out,
    ]);
    expect(Number(frames.trim())).toBe(60);
  },
  E2E_TIMEOUT_MS,
);
