declare module "@react-native/normalize-colors" {
  /** A CSS colour as packed 0xRRGGBBAA, or null when it does not parse. */
  export default function normalizeColor(color: string | number): number | null;
}
