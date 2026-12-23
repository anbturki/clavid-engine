/**
 * The only demuxers ffmpeg may use on files people add. A playlist (HLS, concat, ...) would make
 * ffmpeg open whatever files it lists, including ones outside the asset root, so those are never allowed.
 */
export const INPUT_DEMUXERS = [
  "mov",
  "matroska",
  "avi",
  "mp3",
  "wav",
  "aac",
  "ogg",
  "flac",
  "image2",
  "png_pipe",
  "jpeg_pipe",
  "gif",
  "webp_pipe",
  "bmp_pipe",
] as const;

const FORMAT_WHITELIST = "-format_whitelist";

/** ffmpeg arguments that open `file` with the allowed demuxers only. */
export const untrustedInput = (file: string) => [
  FORMAT_WHITELIST,
  INPUT_DEMUXERS.join(","),
  "-i",
  file,
];

/** The same limit for ffprobe, which takes the file as its last argument. */
export const untrustedProbe = (file: string) => [FORMAT_WHITELIST, INPUT_DEMUXERS.join(","), file];
