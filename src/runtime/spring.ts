/**
 * Remotion's `spring()` contract (remotion.dev/docs/spring) on the closed form of m x'' + b x' + k x = 0 from rest.
 * Like Reanimated 2 and React Native (MIT), which Remotion credits, every damping ratio >= 1 uses the critical form;
 * that is what makes the documented `measureSpring({ fps: 30, config: { damping: 200 } }) === 23` hold.
 */
export type SpringConfig = {
  mass: number;
  damping: number;
  stiffness: number;
  overshootClamping: boolean;
};
export const SPRING_DEFAULTS: SpringConfig = {
  mass: 1,
  damping: 10,
  stiffness: 100,
  overshootClamping: false,
};
export const MEASURE_THRESHOLD = 0.005;
const MAX_SETTLE_SECONDS = 3600;

type Motion = { omega0: number; zeta: number; omega1: number };

const motionOf = ({ mass, damping, stiffness }: SpringConfig): Motion => {
  if (!(mass > 0) || !(stiffness > 0) || !(damping >= 0))
    throw new Error("spring: mass and stiffness must be positive and damping not negative");
  const omega0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  return { omega0, zeta, omega1: zeta < 1 ? omega0 * Math.sqrt(1 - zeta * zeta) : 0 };
};

/** Progress from 0 towards 1 after `seconds`. */
const progressAt = (seconds: number, { omega0, zeta, omega1 }: Motion) => {
  if (seconds <= 0) return 0;
  if (zeta >= 1) return 1 - Math.exp(-omega0 * seconds) * (1 + omega0 * seconds);
  const envelope = Math.exp(-zeta * omega0 * seconds);
  return (
    1 -
    envelope *
      (((zeta * omega0) / omega1) * Math.sin(omega1 * seconds) + Math.cos(omega1 * seconds))
  );
};

/** An upper bound on |1 - progress| from `seconds` on, so "stays within the threshold" is exact rather than sampled. */
const deviationBound = (seconds: number, { omega0, zeta, omega1 }: Motion) => {
  if (zeta >= 1) return Math.exp(-omega0 * seconds) * (1 + omega0 * seconds);
  return Math.exp(-zeta * omega0 * seconds) * Math.sqrt(1 + ((zeta * omega0) / omega1) ** 2);
};

/** When an underdamped spring first reaches its target; clamping holds it there instead of letting it swing back. */
const firstCrossing = ({ omega0, zeta, omega1 }: Motion) =>
  zeta >= 1 ? Infinity : (Math.PI - Math.atan(omega1 / (zeta * omega0))) / omega1;

const resolve = (config: Partial<SpringConfig> = {}): SpringConfig => ({
  ...SPRING_DEFAULTS,
  ...config,
});

export type MeasureSpringOptions = {
  fps: number;
  config?: Partial<SpringConfig>;
  threshold?: number;
};

/** Frames until the spring stays within `threshold` of its end value for good. */
export const measureSpring = ({
  fps,
  config,
  threshold = MEASURE_THRESHOLD,
}: MeasureSpringOptions): number => {
  if (!(threshold > 0)) throw new Error("measureSpring: threshold must be positive");
  const motion = motionOf(resolve(config));
  let lastOutside = 0;
  for (let frame = 0; deviationBound(frame / fps, motion) > threshold; frame++) {
    if (frame / fps > MAX_SETTLE_SECONDS)
      throw new Error("measureSpring: the spring never settles (is damping 0?)");
    if (Math.abs(1 - progressAt(frame / fps, motion)) > threshold) lastOutside = frame;
  }
  return lastOutside + 1;
};

export type SpringOptions = {
  frame: number;
  fps: number;
  config?: Partial<SpringConfig>;
  from?: number;
  to?: number;
  durationInFrames?: number;
  durationRestThreshold?: number;
  delay?: number;
  reverse?: boolean;
};

/** Applied as documented: stretch to `durationInFrames`, then reverse, then delay. */
export const spring = ({
  frame,
  fps,
  config,
  from = 0,
  to = 1,
  durationInFrames,
  durationRestThreshold,
  delay = 0,
  reverse = false,
}: SpringOptions): number => {
  const resolved = resolve(config);
  const motion = motionOf(resolved);
  const stretching = durationInFrames !== undefined || reverse;
  const natural = stretching
    ? measureSpring({
        fps,
        config: resolved,
        threshold: durationRestThreshold ?? MEASURE_THRESHOLD,
      })
    : 0;
  const span = durationInFrames ?? natural;
  const delayed = Math.max(0, frame - delay);
  const directed = reverse ? span - delayed : delayed;
  const naturalFrame =
    durationInFrames === undefined ? directed : (directed * natural) / durationInFrames;
  const seconds = Math.max(0, naturalFrame) / fps;
  const progress =
    resolved.overshootClamping && seconds >= firstCrossing(motion)
      ? 1
      : progressAt(seconds, motion);
  return from + (to - from) * progress;
};

/** `Easing.spring(config)`: the spring normalised to an interpolation's 0..1 progress, measured as if it took 30 frames. */
export const springEasing =
  (config: Partial<SpringConfig> & { durationRestThreshold?: number } = {}) =>
  (t: number) =>
    spring({
      frame: t * 30,
      fps: 30,
      config,
      durationInFrames: 30,
      durationRestThreshold: config.durationRestThreshold,
    });
