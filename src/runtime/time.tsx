import React, { createContext, useContext } from "react";

/** What a clip sees: its own frame (0 at its start) and the video's size and rate. */
export type TimeState = {
  frame: number;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
};

export const TimeContext = createContext<TimeState | null>(null);

export const useTime = (): TimeState => {
  const time = useContext(TimeContext);
  if (!time) throw new Error("rendered outside the engine's time context");
  return time;
};

export const useCurrentFrame = () => useTime().frame;

export const useVideoConfig = () => {
  const { fps, width, height, durationInFrames } = useTime();
  return { fps, width, height, durationInFrames };
};

const FILL: React.CSSProperties = {
  position: "absolute",
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  display: "flex",
  flexDirection: "column",
};

export const AbsoluteFill = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ style, ...rest }, ref) => <div ref={ref} style={{ ...FILL, ...style }} {...rest} />,
);
AbsoluteFill.displayName = "AbsoluteFill";
