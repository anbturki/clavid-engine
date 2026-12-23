import type React from "react";
import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { EasingLibrary, Timeline } from "../timeline";
import { FRAME_OUTCOMES, type FrameOutcome, pendingLabels, whenIdle } from "./readiness";
import { Stage } from "./Stage";

/** What the render server drives through `window.__engine`. */
export type EngineHandle = {
  load(timeline: Timeline, easings?: EasingLibrary): Promise<FrameOutcome>;
  seek(frame: number): Promise<FrameOutcome>;
  pending(): string[];
};

declare global {
  interface Window {
    __engine?: EngineHandle;
  }
}

type View = { timeline: Timeline | null; frame: number; easings?: EasingLibrary };

const [READY] = FRAME_OUTCOMES;

const nextPaint = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );

/** Mounts the stage and exposes the handle; a frame counts as ready once React committed, every hold is released (or timed out), fonts settled and the page painted. */
export const mountEngine = (root: HTMLElement) => {
  let view: View = { timeline: null, frame: 0 };
  const listeners = new Set<() => void>();
  const set = (next: View) => {
    view = next;
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  const App: React.FC = () => {
    const current = useSyncExternalStore(subscribe, () => view);
    return current.timeline ? (
      <Stage timeline={current.timeline} frame={current.frame} easings={current.easings} />
    ) : null;
  };

  const ready = async (): Promise<FrameOutcome> => {
    const first = await whenIdle();
    if (first.outcome !== READY) return first;
    await document.fonts.ready;
    await nextPaint();
    return whenIdle();
  };

  const reactRoot = createRoot(root);
  flushSync(() => reactRoot.render(<App />));

  window.__engine = {
    load: async (timeline, easings) => {
      flushSync(() => set({ timeline, frame: 0, easings }));
      return ready();
    },
    seek: async (frame) => {
      flushSync(() => set({ ...view, frame }));
      return ready();
    },
    pending: pendingLabels,
  };
};
