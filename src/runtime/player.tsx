import type React from "react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import type { EasingLibrary, Timeline } from "../timeline";
import { AudioEngineContext } from "./audio-context";
import { createAudioEngine } from "./audio-engine";
import { setPageMode } from "./environment";
import { previewMedia, RENDER_MODES } from "./media-context";
import { Playback } from "./playback";
import { clockFrame, type PlayerClock } from "./player-clock";
import {
  AUDIO,
  ERROR,
  forwardedKey,
  isPlayerCommand,
  KEY,
  LOAD,
  MIX,
  NORMAL_SPEED,
  PAUSE,
  PLAY,
  type PlaybackSpeed,
  type PlayerEvent,
  READY,
  SEEK,
  SPEED,
  STATE,
} from "./player-protocol";

type PlayerState = {
  timeline: Timeline | null;
  frame: number;
  playing: boolean;
  speed: PlaybackSpeed;
  easings?: EasingLibrary;
};

const post = (event: PlayerEvent) => window.parent.postMessage(event, window.location.origin);

/** Fits the timeline's canvas inside the window, keeping its aspect ratio. */
const useFitScale = (width: number, height: number) => {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return Math.min(size.w / width, size.h / height);
};

const PreviewPlayback: React.FC<{
  timeline: Timeline;
  frame: number;
  playing: boolean;
  speed: PlaybackSpeed;
  loadCount: number;
  easings: EasingLibrary | undefined;
}> = ({ timeline, frame, playing, speed, loadCount, easings }) => (
  <Playback
    timeline={timeline}
    frame={frame}
    scale={useFitScale(timeline.width, timeline.height)}
    media={previewMedia(timeline, playing, { speed })}
    loadCount={loadCount}
    easings={easings}
    onError={(message) => post({ type: ERROR, message })}
  />
);

/** The live preview: plays a timeline in real time in the browser, driven by postMessage from the host page (same origin only). */
export const mountPlayer = (root: HTMLElement) => {
  setPageMode(RENDER_MODES[1]);
  let state: PlayerState = { timeline: null, frame: 0, playing: false, speed: NORMAL_SPEED };
  let loadCount = 0;
  let jumped = true;
  const audio = createAudioEngine(
    (timeline, id) => previewMedia(timeline, false).asset(id),
    (audioState) => post({ type: AUDIO, state: audioState }),
  );
  const listeners = new Set<() => void>();
  const set = (next: Partial<PlayerState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
    if (!state.timeline) return;
    post({
      type: STATE,
      frame: state.frame,
      playing: state.playing,
      durationInFrames: state.timeline.durationInFrames,
      fps: state.timeline.fps,
    });
    audio.sync(state.timeline, state.frame, state.playing, jumped);
    jumped = false;
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  let clock: PlayerClock = { startedAt: 0, fromFrame: 0 };
  const tick = (now: number) => {
    if (state.playing && state.timeline) {
      const frame = clockFrame(clock, now, { ...state.timeline, speed: state.speed });
      if (frame < state.frame) jumped = true;
      if (frame !== state.frame) set({ frame });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  window.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (event.origin !== window.location.origin || !isPlayerCommand(event.data)) return;
    const command = event.data;
    if (command.type === PLAY || (command.type === LOAD && command.autoplay)) audio.unlock();
    const restart = (frame: number) => {
      clock = { startedAt: performance.now(), fromFrame: frame };
      jumped = true;
    };
    switch (command.type) {
      case LOAD: {
        loadCount++;
        const frame = Math.max(
          0,
          Math.min(command.frame ?? 0, command.timeline.durationInFrames - 1),
        );
        restart(frame);
        set({
          timeline: command.timeline,
          frame,
          playing: command.autoplay ?? false,
          easings: command.easings,
        });
        break;
      }
      case SEEK: {
        const frame = Math.max(
          0,
          Math.min(command.frame, (state.timeline?.durationInFrames ?? 1) - 1),
        );
        restart(frame);
        set({ frame });
        break;
      }
      case PLAY:
        restart(state.frame);
        set({ playing: true });
        break;
      case PAUSE:
        set({ playing: false });
        break;
      case MIX:
        audio.setMix(command.mix);
        break;
      case SPEED:
        restart(state.frame);
        set({ speed: command.speed });
        audio.setSpeed(command.speed);
        break;
    }
  });

  const App: React.FC = () => {
    const current = useSyncExternalStore(subscribe, () => state);
    return current.timeline ? (
      <PreviewPlayback
        timeline={current.timeline}
        frame={current.frame}
        playing={current.playing}
        speed={current.speed}
        loadCount={loadCount}
        easings={current.easings}
      />
    ) : null;
  };
  for (const type of ["pointerdown", "keydown"] as const)
    window.addEventListener(type, () => audio.unlock());
  window.addEventListener("keydown", (event) => {
    if (event.key === " ") event.preventDefault();
    post({ type: KEY, keydown: forwardedKey(event) });
  });
  createRoot(root).render(
    <AudioEngineContext.Provider value={audio}>
      <App />
    </AudioEngineContext.Provider>,
  );
  post({ type: READY });
};
