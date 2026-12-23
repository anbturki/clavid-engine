/** Stands in for one `@remotion/google-fonts/<Family>` module: loads the family from Google Fonts CSS and holds frames until it is ready. */
import { hold, release } from "../readiness";

const loaded = new Set<string>();

const GOOGLE_CSS = "https://fonts.googleapis.com/css2";
const WEIGHTS = ["100", "200", "300", "400", "500", "600", "700", "800", "900"];
const ITALIC = "italic";

// Google answers 200 for a weight a family lacks, but 400 for the whole request when it has
// no italics at all; so italics are asked for apart, and only for text that uses them.
export const fontCssUrl = (family: string, italic: boolean) => {
  const axis = WEIGHTS.map((weight) => `${italic ? 1 : 0},${weight}`).join(";");
  return `${GOOGLE_CSS}?family=${encodeURIComponent(family)}:ital,wght@${axis}&display=block`;
};

export const googleFontLoader =
  (family: string) =>
  (style = "normal") => {
    const italic = style === ITALIC;
    const key = `${family}:${italic}`;
    if (!loaded.has(key) && typeof document !== "undefined") {
      loaded.add(key);
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = fontCssUrl(family, italic);
      const handle = hold(`font ${family}`);
      link.onload = () => {
        Promise.all(
          WEIGHTS.map((weight) =>
            document.fonts.load(`${italic ? `${ITALIC} ` : ""}${weight} 16px "${family}"`),
          ),
        )
          .catch(() => undefined)
          .finally(() => release(handle));
      };
      link.onerror = () => release(handle);
      document.head.appendChild(link);
    }
    return { fontFamily: family, waitUntilDone: () => document.fonts.ready };
  };
