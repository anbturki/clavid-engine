/** Contiguous [start, end) frame ranges, at most `count` of them and none shorter than `minFrames` (except a short total). */
export const chunkRanges = (
  total: number,
  count: number,
  minFrames: number,
): [number, number][] => {
  const n = Math.max(1, Math.min(count, Math.floor(total / minFrames)));
  const size = Math.ceil(total / n);
  return Array.from(
    { length: n },
    (_, i) => [i * size, Math.min(total, (i + 1) * size)] as [number, number],
  ).filter(([a, b]) => b > a);
};

/** Contiguous [start, end) ranges of `size` frames, the last one shorter when `total` does not divide evenly. */
export const partRanges = (total: number, size: number): [number, number][] =>
  Array.from(
    { length: Math.ceil(total / size) },
    (_, i) => [i * size, Math.min(total, (i + 1) * size)] as [number, number],
  );
