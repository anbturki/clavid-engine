#!/usr/bin/env bun
import { writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { createEngine } from "./engine";
import { exportSettingsFor } from "./service/export-settings";

const COMMANDS = ["still", "render"] as const;
type Command = (typeof COMMANDS)[number];
const [STILL] = COMMANDS;
const isCommand = (value: string | undefined): value is Command =>
  COMMANDS.some((command) => command === value);

const USAGE = `Usage:
  clavid-engine still  <timeline.json> <out.png> [--frame N] [--scale S] [--assets DIR]
  clavid-engine render <timeline.json> <out.mp4> [--scale S] [--concurrency N] [--assets DIR]

Asset paths in a timeline resolve from its own folder, or from --assets.
CLAVID_FFMPEG, CLAVID_FFPROBE and CLAVID_CHROMIUM override the binaries used.`;
const USAGE_EXIT_CODE = 2;
const PROGRESS_STEP = 10;

const print = (line: string) => process.stdout.write(`${line}\n`);
const printError = (line: string) => process.stderr.write(`${line}\n`);

const parseCommandLine = () =>
  parseArgs({
    args: Bun.argv.slice(2),
    allowPositionals: true,
    options: {
      frame: { type: "string", default: "0" },
      scale: { type: "string", default: "1" },
      concurrency: { type: "string" },
      assets: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

const progressPrinter = () => {
  let last = 0;
  return (done: number, total: number) => {
    const percent = Math.floor((done / total) * 100);
    if (percent < last + PROGRESS_STEP && done !== total) return;
    last = percent;
    print(`${percent}% (${done}/${total})`);
  };
};

const main = async (): Promise<number> => {
  const { values, positionals } = parseCommandLine();
  const [command, input, output] = positionals;
  if (values.help) {
    print(USAGE);
    return 0;
  }
  if (!isCommand(command) || !input || !output) {
    printError(USAGE);
    return USAGE_EXIT_CODE;
  }

  const file = path.resolve(input);
  const out = path.resolve(output);
  const assetRoot = values.assets ? path.resolve(values.assets) : path.dirname(file);
  const scale = Number(values.scale);
  const timeline: unknown = await Bun.file(file).json();
  const engine = createEngine({
    ffmpeg: process.env.CLAVID_FFMPEG,
    ffprobe: process.env.CLAVID_FFPROBE,
    chromium: process.env.CLAVID_CHROMIUM,
  });
  try {
    if (command === STILL) {
      const frame = Number(values.frame);
      writeFileSync(out, await engine.still(timeline, { assetRoot, scale, frame }));
      print(`still -> ${out}`);
      return 0;
    }
    const result = await engine.render(timeline, {
      assetRoot,
      out,
      settings: exportSettingsFor(undefined, scale),
      concurrency: values.concurrency ? Number(values.concurrency) : undefined,
      onProgress: progressPrinter(),
    });
    print(`render -> ${result.out} (${result.frames} frames, ${(result.ms / 1000).toFixed(1)} s)`);
    return 0;
  } finally {
    await engine.close();
  }
};

try {
  process.exitCode = await main();
} catch (error) {
  printError(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
