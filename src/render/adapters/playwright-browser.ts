import { type CDPSession, chromium, type Browser as PwBrowser } from "playwright-core";
import type {} from "../../runtime/mount";
import { FRAME_OUTCOMES, type FrameOutcome } from "../../runtime/readiness";
import type { EasingLibrary, Timeline } from "../../timeline";
import {
  type Browser,
  type CaptureFormat,
  FrameTimeout,
  type NetworkPolicy,
  type PageSession,
  type Viewport,
} from "../ports";

const JPEG_QUALITY = 92;
const TIMEOUT = FRAME_OUTCOMES[1];
const READY_TIMEOUT_MS = 60_000;
const MAX_RETAKES = 10;

// Chromium can return a picture before every part of a detailed page is drawn, so a frame counts only once two pictures in a row match.
const takePicture = async (cdp: CDPSession, format: CaptureFormat) => {
  const { data } = await cdp.send("Page.captureScreenshot", {
    format,
    quality: format === "jpeg" ? JPEG_QUALITY : undefined,
    optimizeForSpeed: true,
    fromSurface: true,
  });
  return data;
};

/** Headless Chromium through Playwright; frames are captured with the DevTools screenshot call (no animation, the engine owns time). */
export const createPlaywrightBrowser = async (
  options: { executablePath?: string; onClosed?: () => void } = {},
): Promise<Browser> => {
  // sRGB output regardless of the host display profile, so #ff0000 stays 255,0,0.
  const browser: PwBrowser = await chromium.launch({
    headless: true,
    executablePath: options.executablePath,
    args: ["--force-color-profile=srgb"],
  });
  if (options.onClosed) browser.on("disconnected", options.onClosed);
  return {
    open: async (url: string, viewport: Viewport, network: NetworkPolicy): Promise<PageSession> => {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: viewport.scale,
      });
      if (network !== "any") {
        const allowed = new Set([new URL(url).origin, ...network]);
        await context.route("**/*", (route) =>
          allowed.has(new URL(route.request().url()).origin)
            ? route.continue()
            : route.abort("blockedbyclient"),
        );
      }
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(url);
      await page.waitForFunction(() => window.__engine !== undefined, undefined, {
        timeout: READY_TIMEOUT_MS,
      });
      const cdp = await context.newCDPSession(page);
      const check = (outcome: FrameOutcome | undefined) => {
        if (errors.length) throw new Error(`page error: ${errors.join("; ")}`);
        if (outcome?.outcome === TIMEOUT)
          throw new FrameTimeout(outcome.labels, outcome.timeoutMs, outcome.retries);
      };
      return {
        load: async (timeline: Timeline, easings?: EasingLibrary) => {
          check(
            await page.evaluate(([t, e]) => window.__engine?.load(t, e), [
              timeline,
              easings,
            ] as const),
          );
        },
        seek: async (frame: number) => {
          check(await page.evaluate((f) => window.__engine?.seek(f), frame));
        },
        capture: async (format: CaptureFormat) => {
          let previous = await takePicture(cdp, format);
          for (let retake = 0; retake < MAX_RETAKES; retake++) {
            const current = await takePicture(cdp, format);
            if (current === previous) break;
            previous = current;
          }
          return Buffer.from(previous, "base64");
        },
        close: () => context.close(),
      };
    },
    close: () => browser.close(),
  };
};
