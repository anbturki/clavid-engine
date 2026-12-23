/**
 * Frames are captured only when nothing is pending: images decoding, fonts loading, media an element loads.
 * Anything asynchronous that affects pixels takes a hold and releases it when done, like Remotion's delayRender.
 */

/** Remotion's default: a hold not released within 30 s fails the frame (remotion.dev/docs/delay-render#timeout). */
export const DEFAULT_HOLD_TIMEOUT_MS = 30_000;

export type HoldOptions = { timeoutInMilliseconds?: number; retries?: number };

export const FRAME_OUTCOMES = ["ready", "timeout"] as const;
const [READY, TIMEOUT] = FRAME_OUTCOMES;

/** `timeout`: a hold outlived its deadline; the renderer may reopen the page and retry the frame `retries` times. */
export type FrameOutcome =
  | { outcome: typeof READY }
  | { outcome: typeof TIMEOUT; labels: string[]; timeoutMs: number; retries: number };

type Hold = { label: string; deadline: number; timeoutMs: number; retries: number };
type Waiter = { resolve: (outcome: FrameOutcome) => void; reject: (error: Error) => void };

const pending = new Map<number, Hold>();
let nextHandle = 1;
let waiters: Waiter[] = [];
let fatal: Error | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

const finish = (settle: (waiter: Waiter) => void) => {
  const done = waiters;
  waiters = [];
  done.forEach(settle);
};

const check = () => {
  if (timer) clearTimeout(timer);
  timer = undefined;
  if (waiters.length === 0) return;
  if (fatal) return finish((w) => w.reject(fatal as Error));
  if (pending.size === 0) return finish((w) => w.resolve({ outcome: READY }));
  const holds = [...pending.values()];
  const expired = holds.filter((h) => h.deadline <= Date.now());
  if (expired.length) {
    const outcome: FrameOutcome = {
      outcome: TIMEOUT,
      labels: expired.map((h) => h.label),
      timeoutMs: Math.max(...expired.map((h) => h.timeoutMs)),
      retries: Math.max(...expired.map((h) => h.retries)),
    };
    return finish((w) => w.resolve(outcome));
  }
  timer = setTimeout(check, Math.min(...holds.map((h) => h.deadline)) - Date.now());
};

export const hold = (label: string, options: HoldOptions = {}): number => {
  const handle = nextHandle++;
  const timeoutMs = options.timeoutInMilliseconds ?? DEFAULT_HOLD_TIMEOUT_MS;
  pending.set(handle, {
    label,
    deadline: Date.now() + timeoutMs,
    timeoutMs,
    retries: options.retries ?? 0,
  });
  queueMicrotask(check);
  return handle;
};

export const release = (handle: number) => {
  pending.delete(handle);
  queueMicrotask(check);
};

/** Stops the render for good: every wait rejects with `error`, and the caller's code stops here too. */
export const cancel = (error: unknown): never => {
  fatal = error instanceof Error ? error : new Error(String(error));
  queueMicrotask(check);
  throw fatal;
};

export const pendingLabels = () => [...pending.values()].map((h) => h.label);

export const whenIdle = (): Promise<FrameOutcome> =>
  new Promise((resolve, reject) => {
    waiters.push({ resolve, reject });
    queueMicrotask(check);
  });

/** Test seam: a fresh page starts with no holds and no fatal error. */
export const resetReadiness = () => {
  pending.clear();
  waiters = [];
  fatal = undefined;
  if (timer) clearTimeout(timer);
  timer = undefined;
};
