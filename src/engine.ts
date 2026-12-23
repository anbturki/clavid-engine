import { createBunBundler } from "./render/adapters/bun-bundler";
import { createFfmpegEncoder } from "./render/adapters/ffmpeg-encoder";
import { createFfmpegMedia } from "./render/adapters/ffmpeg-media";
import { createPlaywrightBrowser } from "./render/adapters/playwright-browser";
import { createRenderService } from "./service/render-service";

/** Origins render pages may reach on a locked-down server: web fonts only. */
export const FONT_ORIGINS = ["https://fonts.googleapis.com", "https://fonts.gstatic.com"];

/** Binary paths. */
export type EngineConfig = { ffmpeg?: string; ffprobe?: string; chromium?: string };

/** `lockNetwork`: for timelines you do not trust; renders reach web fonts only and remote media is refused. */
export type EngineOptions = { lockNetwork?: boolean };

/** The composition root: default adapters wired to one render service. */
export const createEngine = (config: EngineConfig, options: EngineOptions = {}) =>
  createRenderService({
    bundler: createBunBundler(),
    browser: (onClosed) => createPlaywrightBrowser({ executablePath: config.chromium, onClosed }),
    encoder: createFfmpegEncoder(config.ffmpeg),
    media: createFfmpegMedia({ ffmpeg: config.ffmpeg, ffprobe: config.ffprobe }),
    network: options.lockNetwork ? FONT_ORIGINS : "any",
  });
