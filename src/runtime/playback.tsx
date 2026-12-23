import React from "react";
import type { EasingLibrary, Timeline } from "../timeline";
import { ScaleContext } from "./environment";
import { MediaContext, type MediaResolver } from "./media-context";
import { Stage } from "./Stage";

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

class StageBoundary extends React.Component<
  { children: React.ReactNode; resetKey: number; onError: (message: string) => void },
  { error?: string }
> {
  state: { error?: string } = {};
  static getDerivedStateFromError(error: unknown) {
    return { error: messageOf(error) };
  }
  componentDidCatch(error: unknown) {
    this.props.onError(messageOf(error));
  }
  componentDidUpdate(previous: { resetKey: number }) {
    if (previous.resetKey !== this.props.resetKey && this.state.error)
      this.setState({ error: undefined });
  }
  render() {
    return this.state.error ? (
      <div style={{ color: "#f87171", font: "14px system-ui", padding: 16 }}>
        {this.state.error}
      </div>
    ) : (
      this.props.children
    );
  }
}

/** The stage at `scale`, centred in its parent; a drawing error shows in place of the frame until the next load. */
export const Playback: React.FC<{
  timeline: Timeline;
  frame: number;
  scale: number;
  media: MediaResolver;
  loadCount: number;
  easings: EasingLibrary | undefined;
  onError: (message: string) => void;
}> = ({ timeline, frame, scale, media, loadCount, easings, onError }) => (
  <div
    style={{
      width: "100%",
      height: "100%",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    }}
  >
    <div
      style={{
        width: timeline.width * scale,
        height: timeline.height * scale,
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          transform: `scale(${scale})`,
          transformOrigin: "0 0",
          position: "absolute",
          top: 0,
          left: 0,
        }}
      >
        <MediaContext.Provider value={media}>
          <ScaleContext.Provider value={scale}>
            <StageBoundary resetKey={loadCount} onError={onError}>
              <Stage timeline={timeline} frame={frame} easings={easings} />
            </StageBoundary>
          </ScaleContext.Provider>
        </MediaContext.Provider>
      </div>
    </div>
  </div>
);
