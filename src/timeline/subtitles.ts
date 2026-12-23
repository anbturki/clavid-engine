import type { Cue } from "./schema";

// Anchored with bounded counts: an unanchored search on a long line of digits takes quadratic time.
const TIMESTAMP = /^(?:(\d{1,4}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/;
const TAG = /<[^<>]*>/g;
const ARROW = "-->";

const toSeconds = (stamp: string): number => {
  const match = TIMESTAMP.exec(stamp.trim());
  if (!match) throw new Error(`bad subtitle timestamp "${stamp}"`);
  const [, hours = "0", minutes, secs, fraction] = match;
  return (
    Number(hours) * 3600 +
    Number(minutes) * 60 +
    Number(secs) +
    Number(fraction.padEnd(3, "0")) / 1000
  );
};

/** Cues from SRT or WebVTT text: blocks split on blank lines, the line with "-->" gives the times, the lines after it are the text. */
export const parseSubtitles = (text: string): Cue[] =>
  text
    .replace(/\r/g, "")
    .replace(/^﻿/, "")
    .split(/\n{2,}/)
    .flatMap((block) => {
      const lines = block.split("\n").filter((l) => l.trim() !== "");
      const timing = lines.findIndex((l) => l.includes(ARROW));
      if (timing < 0) return [];
      const [start, rest] = lines[timing].split(ARROW);
      const end = rest.trim().split(/\s+/)[0];
      const body = lines
        .slice(timing + 1)
        .join("\n")
        .replace(TAG, "");
      return body ? [{ start: toSeconds(start), end: toSeconds(end), text: body }] : [];
    });

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

const stamp = (seconds: number, separator: string) => {
  const ms = Math.round(seconds * 1000);
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}${separator}${pad(ms % 1000, 3)}`;
};

export const toSrt = (cues: readonly Cue[]) =>
  cues
    .map((c, i) => `${i + 1}\n${stamp(c.start, ",")} --> ${stamp(c.end, ",")}\n${c.text}\n`)
    .join("\n");

export const toVtt = (cues: readonly Cue[]) =>
  `WEBVTT\n\n${cues.map((c) => `${stamp(c.start, ".")} --> ${stamp(c.end, ".")}\n${c.text}\n`).join("\n")}`;
