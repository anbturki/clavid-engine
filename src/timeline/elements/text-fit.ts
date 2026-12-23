import { TEXT_FIT, type TextFit } from "../../elements";

/** How close the search gets to the largest size that fits, in pixels. */
const PRECISION = 0.1;
const GROW_LIMIT = 10;

export type FitRequest = { mode: TextFit; base: number; min: number; max?: number };

/** The largest font size between the bounds for which `fits` holds, by halving the gap; `none` keeps the base size. */
export const fitFontSize = (request: FitRequest, fits: (size: number) => boolean): number => {
  const { mode, base, min } = request;
  if (mode === TEXT_FIT.none) return base;
  if (mode === TEXT_FIT.shrink && fits(base)) return base;
  let low = mode === TEXT_FIT.shrink ? Math.min(min, base) : base;
  let high = mode === TEXT_FIT.shrink ? base : (request.max ?? base * GROW_LIMIT);
  if (!fits(low)) return low;
  if (fits(high)) return high;
  while (high - low > PRECISION) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
};
