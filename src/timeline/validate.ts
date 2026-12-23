import { z } from "zod";
import {
  type Catalogue,
  type EasingLibrary,
  elementProblems,
  PLATFORM_CATALOGUE,
  PLATFORM_EASINGS,
  tokenValues,
  varsProblems,
} from "./elements";
import { isSampleMedia, SAMPLE_MEDIA, sampleNameOf } from "./samples";
import { CLIP_KIND, type Timeline, timelineSchema } from "./schema";
import { themeProblems } from "./theme-tokens";
import { clipEnd } from "./time";

export type Problem = { path: string; message: string };
export type Validation =
  | { ok: true; timeline: Timeline; warnings: Problem[] }
  | { ok: false; errors: Problem[] };

const sampleProblems = (assets: Timeline["assets"]): Problem[] =>
  Object.entries(assets).flatMap(([id, { src }]) => {
    const name = sampleNameOf(src);
    if (name === undefined || isSampleMedia(name)) return [];
    return [
      {
        path: `assets.${id}.src`,
        message: `unknown sample "${name}": the engine ships ${SAMPLE_MEDIA.join(", ")}`,
      },
    ];
  });

const referencesAsset = (clip: Timeline["tracks"][number]["clips"][number]) =>
  "asset" in clip ? clip.asset : undefined;

/** Checks the document against the schema, then what the schema cannot express: references, unique ids, overruns. */
export const validateTimeline = (
  input: unknown,
  catalogue: Catalogue = PLATFORM_CATALOGUE,
  easings: EasingLibrary = PLATFORM_EASINGS,
): Validation => {
  const parsed = timelineSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    };
  const timeline = parsed.data;
  const errors: Problem[] = [];
  const warnings: Problem[] = [];
  const trackIds = new Set<string>();
  const clipIds = new Set<string>();
  for (const { token, message } of themeProblems(timeline.theme))
    errors.push({ path: `theme.${token}`, message });
  errors.push(...sampleProblems(timeline.assets));

  timeline.tracks.forEach((track, t) => {
    if (trackIds.has(track.id))
      errors.push({ path: `tracks.${t}.id`, message: `duplicate track id "${track.id}"` });
    trackIds.add(track.id);
    track.clips.forEach((clip, c) => {
      const path = `tracks.${t}.clips.${c}`;
      if (clipIds.has(clip.id))
        errors.push({ path: `${path}.id`, message: `duplicate clip id "${clip.id}"` });
      clipIds.add(clip.id);
      const asset = referencesAsset(clip);
      if (asset !== undefined && !Object.hasOwn(timeline.assets, asset))
        errors.push({ path: `${path}.asset`, message: `unknown asset "${asset}"` });
      if (clip.kind === CLIP_KIND.subtitle && !clip.cues && !clip.asset)
        errors.push({ path, message: "a subtitle clip needs cues or an asset" });
      if (clip.kind === CLIP_KIND.composition) {
        const tokens = tokenValues(timeline.theme);
        errors.push(...varsProblems(clip.vars, `${path}.vars`, { tokens, easings }));
        const checks = elementProblems(clip.elements, {
          path: `${path}.elements`,
          duration: clip.duration,
          catalogue,
          assets: timeline.assets,
          tokens,
          easings,
          vars: clip.vars,
        });
        errors.push(...checks.errors);
        warnings.push(...checks.warnings);
      }
      if (clipEnd(clip) > timeline.durationInFrames)
        warnings.push({
          path,
          message: `ends at frame ${clipEnd(clip)}, after the timeline's ${timeline.durationInFrames}`,
        });
    });
  });

  return errors.length ? { ok: false, errors } : { ok: true, timeline, warnings };
};

/** For JSON Schema consumers (MCP tool input, editors). */
export const timelineJsonSchema = () => z.toJSONSchema(timelineSchema);
