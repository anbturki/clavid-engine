import type React from "react";
import { useCallback } from "react";
import type { ClipOf, Cue, TextStyle } from "../timeline";
import { useAudioEngine } from "./audio-context";
import { Img } from "./media";
import { useMedia } from "./media-context";
import { AbsoluteFill } from "./time";
import { SyncedVideo } from "./video";

const FILL_IMAGE: React.CSSProperties = { width: "100%", height: "100%", display: "block" };

const textCss = (style: TextStyle = {}): React.CSSProperties => ({
  fontFamily: style.fontFamily ?? "Inter, system-ui, sans-serif",
  fontSize: style.fontSize ?? 64,
  fontWeight: style.fontWeight ?? 700,
  color: style.color ?? "#FFFFFF",
  textAlign: style.align ?? "center",
  lineHeight: style.lineHeight ?? 1.2,
  background: style.background,
  padding: style.padding,
  borderRadius: style.radius,
  whiteSpace: "pre-wrap",
});

export const SolidClip: React.FC<{ clip: ClipOf<"solid"> }> = ({ clip }) => (
  <AbsoluteFill style={{ background: clip.color }} />
);

export const TextClip: React.FC<{ clip: ClipOf<"text"> }> = ({ clip }) => (
  <AbsoluteFill style={{ justifyContent: "center" }}>
    <div style={textCss(clip.style)}>{clip.text}</div>
  </AbsoluteFill>
);

export const ImageClip: React.FC<{ clip: ClipOf<"image"> }> = ({ clip }) => (
  <Img
    src={useMedia().asset(clip.asset)}
    style={{ ...FILL_IMAGE, objectFit: clip.fit ?? "cover" }}
  />
);

const PreviewVideo: React.FC<{ clip: ClipOf<"video">; local: number; fps: number }> = ({
  clip,
  local,
  fps,
}) => {
  const media = useMedia();
  const audio = useAudioEngine();
  const rate = clip.playbackRate ?? 1;
  const attach = useCallback(
    (video: HTMLVideoElement) => audio?.attachVideo(clip.id, video),
    [audio, clip.id],
  );
  return (
    <SyncedVideo
      src={media.asset(clip.asset)}
      seconds={(clip.trimStart ?? 0) + (local * rate) / fps}
      rate={rate}
      style={{ ...FILL_IMAGE, objectFit: clip.fit ?? "cover" }}
      onElement={attach}
    />
  );
};

/** Capture: one pre-extracted frame per timeline frame, written by the server at the timeline's fps from `trimStart`. */
export const VideoClip: React.FC<{ clip: ClipOf<"video">; local: number; fps: number }> = ({
  clip,
  local,
  fps,
}) => {
  const media = useMedia();
  if (media.mode === "preview") return <PreviewVideo clip={clip} local={local} fps={fps} />;
  return (
    <Img
      src={media.videoFrame(clip.id, Math.floor(local * (clip.playbackRate ?? 1)))}
      style={{ ...FILL_IMAGE, objectFit: clip.fit ?? "cover" }}
    />
  );
};

const SUBTITLE_DEFAULTS: TextStyle = {
  fontSize: 44,
  fontWeight: 600,
  background: "rgba(8, 13, 24, 0.72)",
  padding: 14,
  radius: 12,
};

export const activeCue = (cues: readonly Cue[], seconds: number) =>
  cues.find((c) => seconds >= c.start && seconds < c.end);

/** Cues are relative to the clip's start; a subtitle asset is parsed into cues on the server before the page loads. */
export const SubtitleClip: React.FC<{ clip: ClipOf<"subtitle">; local: number; fps: number }> = ({
  clip,
  local,
  fps,
}) => {
  const cue = activeCue(clip.cues ?? [], local / fps);
  if (!cue) return null;
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: "6%" }}>
      <div style={{ ...textCss({ ...SUBTITLE_DEFAULTS, ...clip.style }), maxWidth: "80%" }}>
        {cue.text}
      </div>
    </AbsoluteFill>
  );
};
