import type React from "react";
import { useMemo } from "react";
import {
  type Catalogue,
  findProperty,
  INLINE_BLOCK_TARGETS,
  PRIMITIVE,
  type Target,
  type TextUnits,
  unitStaggerIndex,
} from "../../../timeline";
import { useCatalogue } from "../catalogue-context";
import { styleOf } from "../css";
import { splitUnits, unitCount } from "../motion";
import { animatedValue, type Motion, type Setting } from "../settings";
import { useElementStyle } from "../style-context";

const unitStyle = (units: TextUnits, motion: Motion, catalogue: Catalogue): React.CSSProperties => {
  const settings = new Map<Target, Setting>();
  let block = false;
  for (const [name, track] of Object.entries(units.keyframes)) {
    const def = findProperty(catalogue, name, PRIMITIVE.text);
    if (!def) continue;
    settings.set(def.target, {
      def,
      value: animatedValue(def, track, units.loops?.[name], motion),
    });
    block ||= INLINE_BLOCK_TARGETS.some((t) => t === def.target);
  }
  return { position: "relative", display: block ? "inline-block" : "inline", ...styleOf(settings) };
};

/**
 * The text as one span per word, line or letter, each playing the unit keyframes `stagger` frames after the last.
 * Spans stay inline unless a unit turns or scales, so the browser still orders mixed-direction words.
 */
export const useUnitText = (text: string, units: TextUnits | undefined, frame: number) => {
  const catalogue = useCatalogue();
  const { tokens, easings } = useElementStyle();
  const segments = useMemo(() => units && splitUnits(text, units.by), [text, units]);
  if (!units || !segments) return text;
  const count = unitCount(segments);
  return segments.map((segment, i) => {
    if (segment.unit === undefined) return segment.text;
    const delay = unitStaggerIndex(segment.unit, count, units.order) * units.stagger;
    const motion = { frame: frame - delay, tokens, easings };
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: segments are the text's own pieces in order
      <span key={i} data-unit={segment.unit} style={unitStyle(units, motion, catalogue)}>
        {segment.text}
      </span>
    );
  });
};
