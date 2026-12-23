import type { EasingLibrary, Timeline } from "../timeline";

/** Messages a host page posts to the preview player (in an iframe). */
export const PLAYER_COMMANDS = ["load", "seek", "play", "pause", "mix", "speed"] as const;

/** Monitoring only, like the mix: how fast the preview plays, never written to the timeline or rendered. */
export const PLAYBACK_SPEEDS = [0.25, 0.5, 1, 1.5, 2] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];
export const NORMAL_SPEED: PlaybackSpeed = 1;

/** Monitoring only: what the person hears in the preview, never written to the timeline or rendered. */
export type MixSettings = {
  masterVolume: number;
  masterMuted: boolean;
  mutedTracks: readonly string[];
  soloTracks: readonly string[];
};
export const DEFAULT_MIX: MixSettings = {
  masterVolume: 1,
  masterMuted: false,
  mutedTracks: [],
  soloTracks: [],
};

export type PlayerCommand =
  | {
      type: (typeof PLAYER_COMMANDS)[0];
      timeline: Timeline;
      autoplay?: boolean;
      frame?: number;
      /** Named easings; the built-in ones when absent. */
      easings?: EasingLibrary;
    }
  | { type: (typeof PLAYER_COMMANDS)[1]; frame: number }
  | { type: (typeof PLAYER_COMMANDS)[2] }
  | { type: (typeof PLAYER_COMMANDS)[3] }
  | { type: (typeof PLAYER_COMMANDS)[4]; mix: MixSettings }
  | { type: (typeof PLAYER_COMMANDS)[5]; speed: PlaybackSpeed };

/** Messages the player posts back to its parent. */
export const PLAYER_EVENTS = ["ready", "state", "error", "audio", "key"] as const;

/** `suspended`: the browser has not allowed sound yet; the next click on play (or in the player) unlocks it. */
export const AUDIO_STATES = ["running", "suspended", "unavailable"] as const;
export type AudioState = (typeof AUDIO_STATES)[number];

/** A keydown inside the player: events never leave the iframe's document, so the parent replays it to keep its shortcuts working. */
export type ForwardedKey = {
  key: string;
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  repeat: boolean;
};

export const forwardedKey = (event: KeyboardEvent): ForwardedKey => ({
  key: event.key,
  code: event.code,
  metaKey: event.metaKey,
  ctrlKey: event.ctrlKey,
  shiftKey: event.shiftKey,
  altKey: event.altKey,
  repeat: event.repeat,
});

export type PlayerEvent =
  | { type: (typeof PLAYER_EVENTS)[0] }
  | {
      type: (typeof PLAYER_EVENTS)[1];
      frame: number;
      playing: boolean;
      durationInFrames: number;
      fps: number;
    }
  | { type: (typeof PLAYER_EVENTS)[2]; message: string }
  | { type: (typeof PLAYER_EVENTS)[3]; state: AudioState }
  | { type: (typeof PLAYER_EVENTS)[4]; keydown: ForwardedKey };

export const [LOAD, SEEK, PLAY, PAUSE, MIX, SPEED] = PLAYER_COMMANDS;
export const [READY, STATE, ERROR, AUDIO, KEY] = PLAYER_EVENTS;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isStrings = (value: unknown) =>
  Array.isArray(value) && value.every((v) => typeof v === "string");
const isMix = (value: unknown): value is MixSettings =>
  isRecord(value) &&
  Number.isFinite(value.masterVolume) &&
  typeof value.masterMuted === "boolean" &&
  isStrings(value.mutedTracks) &&
  isStrings(value.soloTracks);

/** Only shape-checks what the player reads; the timeline itself was validated by the engine that served it. */
export const isPlayerCommand = (value: unknown): value is PlayerCommand => {
  if (!isRecord(value)) return false;
  switch (value.type) {
    case LOAD:
      return (
        isRecord(value.timeline) &&
        (value.frame === undefined || Number.isFinite(value.frame)) &&
        (value.easings === undefined || isRecord(value.easings))
      );
    case SEEK:
      return Number.isFinite(value.frame);
    case PLAY:
    case PAUSE:
      return true;
    case MIX:
      return isMix(value.mix);
    case SPEED:
      return PLAYBACK_SPEEDS.some((speed) => speed === value.speed);
    default:
      return false;
  }
};
