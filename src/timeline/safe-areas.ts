/** Insets that platform UI covers, as fractions (top and bottom of the height, left and right of the width). */
export const SAFE_AREAS = [
  "broadcast-title-safe",
  "broadcast-action-safe",
  "meta-reels",
  "instagram-stories",
  "facebook-stories",
  "tiktok-in-feed",
  "tiktok-in-feed-anchor",
  "youtube-shorts",
  "none",
] as const;
export type SafeArea = (typeof SAFE_AREAS)[number];
export const [DEFAULT_SAFE_AREA] = SAFE_AREAS;

type Insets = { top: number; right: number; bottom: number; left: number };

export const SAFE_AREA_INSETS: Record<SafeArea, Insets> = {
  "broadcast-title-safe": { top: 0.05, right: 0.05, bottom: 0.05, left: 0.05 },
  "broadcast-action-safe": { top: 0.035, right: 0.035, bottom: 0.035, left: 0.035 },
  "meta-reels": { top: 0.14, right: 0.06, bottom: 0.35, left: 0.06 },
  "instagram-stories": { top: 0.14, right: 0.06, bottom: 0.35, left: 0.06 },
  "facebook-stories": { top: 0.14, right: 0.06, bottom: 0.2, left: 0.06 },
  "tiktok-in-feed": { top: 0.125, right: 0.2778, bottom: 0.3438, left: 0.1111 },
  "tiktok-in-feed-anchor": { top: 0.1313, right: 0.2222, bottom: 0.4229, left: 0.1111 },
  "youtube-shorts": { top: 0.15, right: 0.1778, bottom: 0.35, left: 0.0444 },
  none: { top: 0, right: 0, bottom: 0, left: 0 },
};

const px = (value: number) => Math.round(value * 100) / 100;

/** A preset's insets in pixels on a canvas, plus the box they leave. */
export const safeBox = (width: number, height: number, area: SafeArea = DEFAULT_SAFE_AREA) => {
  const f = SAFE_AREA_INSETS[area];
  const top = px(f.top * height);
  const right = px(f.right * width);
  const bottom = px(f.bottom * height);
  const left = px(f.left * width);
  return {
    top,
    right,
    bottom,
    left,
    x: left,
    y: top,
    width: px(width - left - right),
    height: px(height - top - bottom),
  };
};
