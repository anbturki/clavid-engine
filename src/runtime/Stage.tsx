import type React from "react";
import { useMemo } from "react";
import {
  type EasingLibrary,
  isActive,
  PLATFORM_EASINGS,
  resolveTheme,
  type Timeline,
  themeFonts,
  tokenValues,
  type VisualClip,
} from "../timeline";
import { ImageClip, SolidClip, SubtitleClip, TextClip, VideoClip } from "./clips";
import { googleFontLoader } from "./compat/google-font";
import { Composition, ElementStyleContext } from "./elements";
import { SafeAreaContext } from "./layout";
import { AssetsContext } from "./media-context";
import { ThemeContext } from "./theme-context";
import { TimeContext } from "./time";
import { clipStyle } from "./transform";

const ClipBody: React.FC<{
  clip: VisualClip;
  local: number;
  fps: number;
  box: { width: number; height: number };
}> = ({ clip, local, fps, box }) => {
  switch (clip.kind) {
    case "solid":
      return <SolidClip clip={clip} />;
    case "text":
      return <TextClip clip={clip} />;
    case "image":
      return <ImageClip clip={clip} />;
    case "video":
      return <VideoClip clip={clip} local={local} fps={fps} />;
    case "subtitle":
      return <SubtitleClip clip={clip} local={local} fps={fps} />;
    case "composition":
      return (
        <Composition
          elements={clip.elements}
          vars={clip.vars}
          frame={local}
          span={clip.duration}
          size={{ width: box.width, height: box.height }}
          origin={{ x: clip.box?.x ?? 0, y: clip.box?.y ?? 0 }}
        />
      );
  }
};

const isVisual = (clip: Timeline["tracks"][number]["clips"][number]): clip is VisualClip =>
  clip.kind !== "audio";

/** Every visual clip active at `frame`, tracks drawn bottom to top; each clip sees its own local frame and the timeline's theme. `easings` are the named easings. */
export const Stage: React.FC<{
  timeline: Timeline;
  frame: number;
  easings?: EasingLibrary;
}> = ({ timeline, frame, easings = PLATFORM_EASINGS }) => {
  const theme = useMemo(() => {
    for (const family of themeFonts(timeline.theme)) googleFontLoader(family)();
    return resolveTheme(timeline.theme);
  }, [timeline.theme]);
  const elementStyle = useMemo(
    () => ({ tokens: tokenValues(timeline.theme), easings }),
    [timeline.theme, easings],
  );
  return (
    <ThemeContext.Provider value={theme}>
      <ElementStyleContext.Provider value={elementStyle}>
        <SafeAreaContext.Provider value={timeline.safeArea}>
          <AssetsContext.Provider value={timeline.assets}>
            <div
              lang={theme.locale}
              dir={theme.direction}
              style={{
                position: "relative",
                width: timeline.width,
                height: timeline.height,
                overflow: "hidden",
                background: timeline.background ?? "#000",
              }}
            >
              {timeline.tracks
                .filter((track) => !track.hidden)
                .flatMap((track) =>
                  track.clips.filter(isVisual).filter((clip) => isActive(clip, frame)),
                )
                .map((clip) => {
                  const local = frame - clip.start;
                  const time = {
                    frame: local,
                    fps: timeline.fps,
                    width: timeline.width,
                    height: timeline.height,
                    durationInFrames: clip.duration,
                  };
                  return (
                    <div key={clip.id} style={clipStyle(clip, local, timeline)}>
                      <TimeContext.Provider value={time}>
                        <ClipBody
                          clip={clip}
                          local={local}
                          fps={timeline.fps}
                          box={clip.box ?? timeline}
                        />
                      </TimeContext.Provider>
                    </div>
                  );
                })}
            </div>
          </AssetsContext.Provider>
        </SafeAreaContext.Provider>
      </ElementStyleContext.Provider>
    </ThemeContext.Provider>
  );
};
