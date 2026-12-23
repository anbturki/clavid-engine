import { type SafeArea, safeBox } from "./safe-areas";

/** Canvas shapes a block can declare it lays out correctly in. */
export const ASPECTS = ["16:9", "9:16", "1:1", "4:5"] as const;
export type Aspect = (typeof ASPECTS)[number];
export const ASPECT_SIZES: Record<Aspect, { width: number; height: number }> = {
  "16:9": { width: 1920, height: 1080 },
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
};

export const isAspect = (value: string): value is Aspect => ASPECTS.some((a) => a === value);

export const ORIENTATIONS = ["landscape", "portrait", "square"] as const;
export type Orientation = (typeof ORIENTATIONS)[number];
const [LANDSCAPE, PORTRAIT, SQUARE] = ORIENTATIONS;

const ratioOf = (aspect: Aspect) => ASPECT_SIZES[aspect].width / ASPECT_SIZES[aspect].height;
const distance = (ratio: number, aspect: Aspect) => Math.abs(Math.log(ratio / ratioOf(aspect)));

const orientationOf = (width: number, height: number): Orientation => {
  if (width === height) return SQUARE;
  return width > height ? LANDSCAPE : PORTRAIT;
};

/** How a canvas is shaped: orientation, the nearest named aspect, `unit` (1% of the short side, for sizing that holds in every aspect) and the `safe` box platform UI leaves clear. */
export const layoutOf = (width: number, height: number, safeArea?: SafeArea) => {
  const ratio = width / height;
  const aspect = ASPECTS.reduce((best, a) =>
    distance(ratio, a) < distance(ratio, best) ? a : best,
  );
  return {
    width,
    height,
    orientation: orientationOf(width, height),
    aspect,
    unit: Math.min(width, height) / 100,
    safe: safeBox(width, height, safeArea),
  };
};

export type Layout = ReturnType<typeof layoutOf>;
