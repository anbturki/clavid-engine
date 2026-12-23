/** Generic media the engine ships so examples and templates have something to show; an asset `src` of `sample:<name>` resolves to it. */
export const SAMPLE_SCHEME = "sample:";
export const SAMPLE_MEDIA = [
  "landscape.jpg",
  "portrait.jpg",
  "screen-desktop.png",
  "screen-mobile.png",
  "clip.mp4",
  "presenter.mp4",
] as const;
export type SampleMedia = (typeof SAMPLE_MEDIA)[number];
const [LANDSCAPE, PORTRAIT, SCREEN_DESKTOP, SCREEN_MOBILE, CLIP, PRESENTER] = SAMPLE_MEDIA;

export const sampleSrc = (name: SampleMedia) => `${SAMPLE_SCHEME}${name}`;
export const sampleNameOf = (src: string) =>
  src.startsWith(SAMPLE_SCHEME) ? src.slice(SAMPLE_SCHEME.length) : undefined;
export const isSampleMedia = (name: string): name is SampleMedia =>
  SAMPLE_MEDIA.some((m) => m === name);

const assetId = (name: SampleMedia) => `sample-${name.slice(0, name.lastIndexOf("."))}`;

/** The asset id of each sample. */
export const SAMPLE_ASSET = {
  landscape: assetId(LANDSCAPE),
  portrait: assetId(PORTRAIT),
  screenDesktop: assetId(SCREEN_DESKTOP),
  screenMobile: assetId(SCREEN_MOBILE),
  clip: assetId(CLIP),
  presenter: assetId(PRESENTER),
} as const;

/** Every sample as a timeline `assets` entry. */
export const SAMPLE_ASSETS: Record<string, { src: string }> = Object.fromEntries(
  SAMPLE_MEDIA.map((name) => [assetId(name), { src: sampleSrc(name) }]),
);
