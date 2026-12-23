/**
 * Preview sound: each audio clip plays through an <audio> element and each unmuted video clip through its own <video>,
 * routed element -> clip gain -> track gain -> master in one AudioContext.
 * Media elements keep pitch at other speeds like the render's atempo; GainNodes allow the schema's volume up to 2.
 */
import {
  audioGainAt,
  CLIP_KIND,
  type Clip,
  type ClipOf,
  isActive,
  type SoundingClip,
  type Timeline,
} from "../timeline";
import { crossOriginFor } from "./media-context";
import { AUDIO_STATES, type AudioState, DEFAULT_MIX, type MixSettings } from "./player-protocol";

const [RUNNING, SUSPENDED, UNAVAILABLE] = AUDIO_STATES;

/** The render mixes at 48 kHz; a fixed context rate avoids resampling glitches on some outputs (Remotion does the same). */
const SAMPLE_RATE = 48_000;
const DRIFT_SECONDS = 0.3;
const PRELOAD_SECONDS = 2;
const CURVE_POINTS_PER_SECOND = 100;
const RAMP_SECONDS = 0.01;

type Voice = {
  element: HTMLMediaElement;
  gain: GainNode;
  source?: MediaElementAudioSourceNode;
  track?: string;
  owned: boolean;
  scheduled: boolean;
};

export type AudioEngine = {
  /** Call synchronously in the handler of a user-initiated play: browsers only start sound close to a gesture. */
  unlock(): void;
  /** A video clip's picture element also carries its sound; returns the detach function. */
  attachVideo(clipId: string, element: HTMLVideoElement): () => void;
  /** `jumped`: the playhead moved by other than playback (seek, load, loop wrap), so elements re-seek and envelopes reschedule. */
  sync(timeline: Timeline, frame: number, playing: boolean, jumped: boolean): void;
  setMix(mix: MixSettings): void;
  /** Preview speed: elements play `speed` times their clip rate and envelopes stretch to match. */
  setSpeed(speed: number): void;
};

const isSounding = (clip: Clip): clip is SoundingClip =>
  clip.kind === CLIP_KIND.audio || clip.kind === CLIP_KIND.video;

const silentEngine = (onState: (state: AudioState) => void): AudioEngine => {
  onState(UNAVAILABLE);
  return {
    unlock: () => undefined,
    attachVideo: () => () => undefined,
    sync: () => undefined,
    setMix: () => undefined,
    setSpeed: () => undefined,
  };
};

export const createAudioEngine = (
  assetUrl: (timeline: Timeline, assetId: string) => string,
  onState: (state: AudioState) => void,
): AudioEngine => {
  if (typeof AudioContext === "undefined") return silentEngine(onState);
  const context = new AudioContext({ sampleRate: SAMPLE_RATE, latencyHint: "interactive" });
  const master = new GainNode(context);
  master.connect(context.destination);
  const trackGains = new Map<string, GainNode>();
  const voices = new Map<string, Voice>();
  const shelf = document.createElement("div");
  shelf.hidden = true;
  document.body.append(shelf);
  let mix = DEFAULT_MIX;
  let speed = 1;
  let current: { timeline: Timeline; frame: number; playing: boolean } | undefined;

  const running = () => context.state === RUNNING;

  const trackGain = (track: string) => {
    const existing = trackGains.get(track);
    if (existing) return existing;
    const gain = new GainNode(context);
    gain.connect(master);
    trackGains.set(track, gain);
    applyTrack(track, gain);
    return gain;
  };

  const applyTrack = (track: string, gain: GainNode) => {
    const soloing = mix.soloTracks.length > 0;
    const audible =
      !mix.mutedTracks.includes(track) && (!soloing || mix.soloTracks.includes(track));
    gain.gain.setTargetAtTime(audible ? 1 : 0, context.currentTime, RAMP_SECONDS);
  };

  /** An element plays through the graph only once the context runs; before that it would bypass every gain. */
  const route = (voice: Voice, track: string) => {
    if (!running()) return;
    if (!voice.source) {
      voice.source = context.createMediaElementSource(voice.element);
      voice.source.connect(voice.gain);
    }
    if (voice.track === track) return;
    if (voice.track) voice.gain.disconnect();
    voice.gain.connect(trackGain(track));
    voice.track = track;
  };

  const audioVoice = (clip: ClipOf<"audio">, timeline: Timeline): Voice => {
    const element = document.createElement("audio");
    element.preload = "auto";
    const src = assetUrl(timeline, clip.asset);
    const crossOrigin = crossOriginFor(src);
    if (crossOrigin) element.crossOrigin = crossOrigin;
    element.src = src;
    shelf.append(element);
    const voice: Voice = {
      element,
      gain: new GainNode(context, { gain: 0 }),
      owned: true,
      scheduled: false,
    };
    voices.set(clip.id, voice);
    return voice;
  };

  const drive = (
    voice: Voice,
    clip: SoundingClip,
    local: number,
    active: boolean,
    playing: boolean,
    jumped: boolean,
  ) => {
    const { element } = voice;
    const rate = clip.playbackRate ?? 1;
    const target = (clip.trimStart ?? 0) + Math.max(0, local) * rate;
    element.playbackRate = rate * speed;
    const shouldPlay = active && playing && voice.source !== undefined;
    if (jumped || !shouldPlay || Math.abs(element.currentTime - target) > DRIFT_SECONDS) {
      if (Math.abs(element.currentTime - target) > 1e-3) element.currentTime = target;
      voice.scheduled = false;
    }
    if (shouldPlay && element.paused) void element.play().catch(() => onState(SUSPENDED));
    if (!shouldPlay && !element.paused) element.pause();
  };

  const shape = (
    voice: Voice,
    clip: SoundingClip,
    local: number,
    fps: number,
    audible: boolean,
  ) => {
    const param = voice.gain.gain;
    if (!audible) {
      param.cancelScheduledValues(0);
      param.setValueAtTime(0, context.currentTime);
      voice.scheduled = false;
      return;
    }
    if (voice.scheduled) return;
    const remaining = clip.duration / fps - local;
    const points = Math.max(2, Math.ceil(remaining * CURVE_POINTS_PER_SECOND));
    const curve = Float32Array.from({ length: points }, (_, i) =>
      audioGainAt(clip, local + (remaining * i) / (points - 1), fps),
    );
    param.cancelScheduledValues(0);
    param.setValueCurveAtTime(curve, context.currentTime, remaining / speed);
    voice.scheduled = true;
  };

  const sync = (timeline: Timeline, frame: number, playing: boolean, jumped: boolean) => {
    current = { timeline, frame, playing };
    const live = new Set<string>();
    for (const track of timeline.tracks.filter((t) => !t.hidden)) {
      for (const clip of track.clips.filter(isSounding)) {
        const active = isActive(clip, frame);
        const soon = frame < clip.start && (clip.start - frame) / timeline.fps <= PRELOAD_SECONDS;
        const voice =
          voices.get(clip.id) ??
          (clip.kind === CLIP_KIND.audio && (active || soon)
            ? audioVoice(clip, timeline)
            : undefined);
        if (!voice) continue;
        live.add(clip.id);
        route(voice, track.id);
        const local = (frame - clip.start) / timeline.fps;
        if (voice.owned) drive(voice, clip, local, active, playing, jumped);
        else if (jumped) voice.scheduled = false;
        const muted = clip.kind === CLIP_KIND.video && clip.muted === true;
        if (!voice.owned) voice.element.muted = muted || voice.source === undefined;
        shape(
          voice,
          clip,
          local,
          timeline.fps,
          active && playing && !muted && voice.source !== undefined,
        );
      }
    }
    for (const [id, voice] of voices) {
      if (live.has(id) || !voice.owned) continue;
      voice.element.pause();
      voice.element.remove();
      voice.gain.disconnect();
      voices.delete(id);
    }
  };

  context.addEventListener("statechange", () => {
    onState(running() ? RUNNING : SUSPENDED);
    if (running() && current) sync(current.timeline, current.frame, current.playing, true);
  });
  onState(running() ? RUNNING : SUSPENDED);

  return {
    unlock: () => {
      if (!running()) void context.resume();
    },
    attachVideo: (clipId, element) => {
      voices.set(clipId, {
        element,
        gain: new GainNode(context, { gain: 0 }),
        owned: false,
        scheduled: false,
      });
      return () => {
        const voice = voices.get(clipId);
        if (voice?.element !== element) return;
        voice.gain.disconnect();
        voices.delete(clipId);
      };
    },
    sync,
    setMix: (next) => {
      mix = next;
      master.gain.setTargetAtTime(
        mix.masterMuted ? 0 : mix.masterVolume,
        context.currentTime,
        RAMP_SECONDS,
      );
      for (const [track, gain] of trackGains) applyTrack(track, gain);
    },
    setSpeed: (next) => {
      speed = next;
      if (current) sync(current.timeline, current.frame, current.playing, true);
    },
  };
};
