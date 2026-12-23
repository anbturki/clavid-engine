import { DEFAULT_EASING, type Easing, type Keyframe } from "../timeline";
import { untrustedInput } from "./input-formats";

/** One sound placed on the timeline: a file (or URL), where it starts and how long it plays, in frames. */
export type AudioSource = {
  input: string;
  start: number;
  duration: number;
  trimStart: number;
  rate: number;
  volume: number;
  volumeKeys?: readonly Keyframe[];
  fadeIn: number;
  fadeOut: number;
};

export type MixPlan = { fps: number; durationInFrames: number; sources: readonly AudioSource[] };

const SAMPLE_RATE = 48_000;
const ATEMPO_MIN = 0.5;
const ATEMPO_MAX = 2;

const num = (n: number) => Number(n.toFixed(6)).toString();

/** atempo accepts 0.5..2 per instance; larger changes chain several. */
export const atempoChain = (rate: number): string[] => {
  const filters: string[] = [];
  let remaining = rate;
  while (remaining > ATEMPO_MAX) {
    filters.push(`atempo=${ATEMPO_MAX}`);
    remaining /= ATEMPO_MAX;
  }
  while (remaining < ATEMPO_MIN) {
    filters.push(`atempo=${ATEMPO_MIN}`);
    remaining /= ATEMPO_MIN;
  }
  if (Math.abs(remaining - 1) > 1e-6) filters.push(`atempo=${num(remaining)}`);
  return filters;
};

/** The keyframe easings of `timeline/time.ts` `valueAt`, as ffmpeg expressions of segment progress `p`. */
const EASE_EXPRESSION: Record<Easing, (p: string) => string> = {
  linear: (p) => p,
  in: (p) => `pow(${p},3)`,
  out: (p) => `1-pow(1-${p},3)`,
  inOut: (p) => `if(lt(${p},0.5),4*pow(${p},3),1-pow(-2*${p}+2,3)/2)`,
};

/** Volume over clip-local seconds with each key's easing, evaluated per audio frame by ffmpeg's `volume` filter; matches `valueAt`. */
export const volumeExpression = (keys: readonly Keyframe[], fps: number): string => {
  const points = [...keys]
    .sort((a, b) => a.frame - b.frame)
    .map((k) => ({ t: k.frame / fps, v: k.value, easing: k.easing ?? DEFAULT_EASING }));
  const last = points[points.length - 1];
  let expr = num(last.v);
  for (let i = points.length - 1; i > 0; i--) {
    const [a, b] = [points[i - 1], points[i]];
    const progress = `(t-${num(a.t)})/${num(b.t - a.t || 1)}`;
    expr = `if(lt(t,${num(b.t)}),${num(a.v)}+(${num(b.v - a.v)})*(${EASE_EXPRESSION[b.easing](progress)}),${expr})`;
  }
  return `if(lt(t,${num(points[0].t)}),${num(points[0].v)},${expr})`;
};

const sourceChain = (source: AudioSource, index: number, fps: number) => {
  const seconds = source.duration / fps;
  const filters = [
    "asetpts=PTS-STARTPTS",
    `aformat=sample_fmts=fltp:sample_rates=${SAMPLE_RATE}:channel_layouts=stereo`,
    ...atempoChain(source.rate),
    source.volumeKeys?.length
      ? `volume='${volumeExpression(source.volumeKeys, fps)}':eval=frame`
      : `volume=${num(source.volume)}`,
    ...(source.fadeIn > 0 ? [`afade=t=in:st=0:d=${num(source.fadeIn)}`] : []),
    ...(source.fadeOut > 0
      ? [`afade=t=out:st=${num(Math.max(0, seconds - source.fadeOut))}:d=${num(source.fadeOut)}`]
      : []),
    `adelay=${Math.round((source.start / fps) * 1000)}:all=1`,
  ];
  return `[${index}:a]${filters.join(",")}[a${index}]`;
};

/** ffmpeg arguments that mix every source into one 24-bit WAV exactly as long as the timeline (compressed once, at mux time). */
export const mixArgs = (plan: MixPlan, out: string): string[] => {
  const total = num(plan.durationInFrames / plan.fps);
  // A silent base from 0 to the end fixes the mix's start and length: adelay shifts timestamps rather than inserting
  // silence, so without a zero-based input the mix began at the first sound and the muxer pulled everything earlier.
  const base = `anullsrc=channel_layout=stereo:sample_rate=${SAMPLE_RATE},atrim=duration=${total},aformat=sample_fmts=fltp[base]`;
  const labels = ["[base]", ...plan.sources.map((_, i) => `[a${i}]`)].join("");
  const graph = [
    base,
    ...plan.sources.map((s, i) => sourceChain(s, i, plan.fps)),
    `${labels}amix=inputs=${plan.sources.length + 1}:normalize=0:duration=first[mix]`,
  ].join(";");
  return [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    // Seeking per input (not atrim in the graph): a trimmed stream keeps its original timestamps, which shifted the whole mix.
    ...plan.sources.flatMap((s) => [
      "-ss",
      num(s.trimStart),
      "-t",
      num((s.duration / plan.fps) * s.rate),
      ...untrustedInput(s.input),
    ]),
    "-filter_complex",
    graph,
    "-map",
    "[mix]",
    "-c:a",
    "pcm_s24le",
    "-ar",
    String(SAMPLE_RATE),
    out,
  ];
};
