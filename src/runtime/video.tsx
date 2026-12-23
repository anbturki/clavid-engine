import type React from "react";
import { useEffect, useRef } from "react";
import { Img } from "./media";
import { crossOriginFor, RENDER_MODES, useMedia } from "./media-context";
import { assetIdOfUrl } from "./routes";
import { useCurrentFrame, useVideoConfig } from "./time";

const [, PREVIEW] = RENDER_MODES;

/** Preview only: seeking every frame stutters, so the element plays on its own and is re-seeked when it drifts. */
const DRIFT_SECONDS = 0.25;

type SyncedVideoProps = {
  src: string;
  seconds: number;
  rate: number;
  style?: React.CSSProperties;
  className?: string;
  onElement?: (video: HTMLVideoElement) => (() => void) | undefined;
};

/** A muted `<video>` kept near `seconds` while the preview plays, and exactly on it while paused. */
export const SyncedVideo: React.FC<SyncedVideoProps> = ({
  src,
  seconds,
  rate,
  style,
  className,
  onElement,
}) => {
  const media = useMedia();
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!onElement || !video) return;
    return onElement(video);
  }, [onElement]);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.playbackRate = rate * media.speed;
    if (Math.abs(video.currentTime - seconds) > DRIFT_SECONDS || !media.playing)
      video.currentTime = seconds;
    if (media.playing && video.paused) void video.play().catch(() => undefined);
    if (!media.playing && !video.paused) video.pause();
  }, [seconds, rate, media.playing, media.speed]);
  return (
    <video
      ref={ref}
      src={src}
      crossOrigin={crossOriginFor(src)}
      muted
      playsInline
      preload="auto"
      style={style}
      className={className}
    />
  );
};

/** Frames are counted at the timeline's fps, as Remotion counts `trimBefore` and `trimAfter` in the composition's frames. */
export type VideoTiming = { trimBefore?: number; trimAfter?: number; playbackRate?: number };

/** The source frame showing at `frame`, or undefined once `trimAfter` is reached. */
export const sourceFrame = (
  frame: number,
  { trimBefore = 0, trimAfter, playbackRate = 1 }: VideoTiming,
): number | undefined => {
  const source = trimBefore + Math.floor(frame * playbackRate);
  if (trimAfter !== undefined && source >= trimAfter) return undefined;
  return source;
};

/** `src` must come from useAsset(id).src. Sound is not played: place the asset as an audio clip on the timeline. */
export type OffthreadVideoProps = VideoTiming & {
  src: string;
  style?: React.CSSProperties;
  className?: string;
};

/**
 * A video inside an element, frame-exact like Remotion's <OffthreadVideo>: rendering shows the frame extracted with ffmpeg
 * outside the browser as an image, the preview plays a muted <video>. The element's own frame drives it.
 */
export const OffthreadVideo: React.FC<OffthreadVideoProps> = ({
  src,
  style,
  className,
  ...timing
}) => {
  const media = useMedia();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const source = sourceFrame(frame, timing);
  if (source === undefined) return null;
  if (media.mode === PREVIEW)
    return (
      <SyncedVideo
        src={src}
        seconds={source / fps}
        rate={timing.playbackRate ?? 1}
        style={style}
        className={className}
      />
    );
  const assetId = assetIdOfUrl(src);
  if (assetId === undefined)
    throw new Error(
      `<OffthreadVideo> renders timeline assets: pass useAsset(id).src, not "${src}"`,
    );
  return <Img src={media.assetFrame(assetId, source)} style={style} className={className} />;
};
OffthreadVideo.displayName = "OffthreadVideo";
