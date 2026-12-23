/** When playback last (re)started, in `performance.now()` time, and from which frame. */
export type PlayerClock = { startedAt: number; fromFrame: number };

/** The frame the preview shows at `now`, wrapping past the end. */
export const clockFrame = (
  clock: PlayerClock,
  now: number,
  { fps, durationInFrames, speed }: { fps: number; durationInFrames: number; speed: number },
) => {
  const elapsed = ((now - clock.startedAt) / 1000) * fps * speed;
  return Math.floor(clock.fromFrame + elapsed) % durationInFrames;
};
