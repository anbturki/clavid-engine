import type { TextEffectData } from "../style-assets";

/** The text effects the platform starts with: stacks of text-style layers, bottom first, the text's own colour on top. */
export const PLATFORM_TEXT_EFFECTS: Readonly<Record<string, TextEffectData>> = {
  outline: { layers: [{ kind: "outline", color: "#000000", width: 4 }] },
  shadow: { layers: [{ kind: "shadow", color: "#00000099", x: 4, y: 6, blur: 6 }] },
  glow: {
    layers: [
      { kind: "shadow", color: "#FFFFFFCC", blur: 18 },
      { kind: "shadow", color: "#FFFFFF80", blur: 6 },
    ],
  },
  neon: {
    layers: [
      { kind: "shadow", color: "#FF2BD6", blur: 28 },
      { kind: "shadow", color: "#FF2BD6", blur: 10 },
      { kind: "outline", color: "#FF2BD6", width: 2 },
    ],
    props: { color: "#FFF5FD" },
  },
  echo: {
    layers: [
      { kind: "fill", color: "#FFFFFF33", x: 14, y: 14 },
      { kind: "fill", color: "#FFFFFF66", x: 7, y: 7 },
    ],
  },
  backgroundBox: { layers: [{ kind: "box", color: "#111827", padding: 12, radius: 10 }] },
  hollow: {
    layers: [{ kind: "outline", color: "#FFFFFF", width: 2 }],
    props: { color: "transparent" },
  },
};
