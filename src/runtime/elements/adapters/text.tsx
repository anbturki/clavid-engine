import type React from "react";
import { useMemo, useRef } from "react";
import {
  TEXT_FIT,
  TEXT_FITS,
  TEXT_LAYER_KIND,
  TEXT_TARGET,
  type TextLayer,
  textLayerSchema,
} from "../../../timeline";
import { googleFontLoader } from "../../compat/google-font";
import { type FitSettings, useTextFit } from "../layout";
import type { PrimitiveAdapter } from "../port";
import { listOf, numberOf, type Settings, settingValue, textOf } from "../settings";
import { useUnitText } from "./text-units";

/** Positioned so copies paint in order: a moved or blurred copy would otherwise paint over the plain text above it. */
const STACKED: React.CSSProperties = { gridArea: "1 / 1", position: "relative" };

const layersOf = (values: readonly unknown[]): TextLayer[] =>
  values.flatMap((value) => {
    const layer = textLayerSchema.safeParse(value);
    return layer.success ? [layer.data] : [];
  });

const moved = (layer: TextLayer) => `${layer.x ?? 0}px ${layer.y ?? 0}px`;

/** One copy of the text under the real one. Copies share the same layout, so each layer lines up with every glyph and line. */
const Layer: React.FC<{ layer: TextLayer; text: React.ReactNode }> = ({ layer, text }) => {
  switch (layer.kind) {
    case TEXT_LAYER_KIND.fill:
      return <div style={{ ...STACKED, color: layer.color, translate: moved(layer) }}>{text}</div>;
    case TEXT_LAYER_KIND.outline:
      return (
        <div
          style={{
            ...STACKED,
            color: "transparent",
            WebkitTextStroke: `${(layer.width ?? 0) * 2}px ${layer.color}`,
            translate: moved(layer),
          }}
        >
          {text}
        </div>
      );
    case TEXT_LAYER_KIND.shadow:
      return (
        <div
          style={{
            ...STACKED,
            color: layer.color,
            translate: moved(layer),
            filter: `blur(${layer.blur ?? 0}px)`,
          }}
        >
          {text}
        </div>
      );
    case TEXT_LAYER_KIND.box: {
      const padding = layer.padding ?? 0;
      return (
        <div style={{ ...STACKED, color: "transparent", translate: moved(layer) }}>
          <span
            style={{
              background: layer.color,
              padding,
              margin: `0 ${-padding}px`,
              borderRadius: layer.radius ?? 0,
              boxDecorationBreak: "clone",
              WebkitBoxDecorationBreak: "clone",
            }}
          >
            {text}
          </span>
        </div>
      );
    }
  }
};

const DEFAULT_SIZE = 64;
const DEFAULT_MIN = 12;

const fitOf = (settings: Settings): FitSettings => {
  const mode = textOf(settings, "text-fit");
  return {
    mode: TEXT_FITS.find((m) => m === mode) ?? TEXT_FIT.none,
    base: numberOf(settings, "font-size") ?? DEFAULT_SIZE,
    min: numberOf(settings, "text-fit-min") ?? DEFAULT_MIN,
    shared: settingValue(settings, "text-fit-shared") === true,
  };
};

/** Text shaped by the browser: Arabic joins, `dir="auto"` picks the direction from the first strong letter. */
export const Text: PrimitiveAdapter = ({ element, settings, style, frame }) => {
  const text = useUnitText(textOf(settings, TEXT_TARGET) ?? "", element.units, frame);
  const family = textOf(settings, "font-family");
  const slant = textOf(settings, "font-style");
  useMemo(() => family && googleFontLoader(family)(slant), [family, slant]);
  const box = useRef<HTMLDivElement>(null);
  useTextFit(box, fitOf(settings));
  const layers = layersOf(listOf(settings, "text-layers"));
  return (
    <div
      ref={box}
      data-element={element.id}
      dir={textOf(settings, "dir") ?? "auto"}
      style={{ display: "flex", flexDirection: "column", ...style }}
    >
      <div style={{ display: "grid", whiteSpaceCollapse: "preserve" }}>
        {layers.map((layer, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: layers are ordered paint passes without ids
          <Layer key={i} layer={layer} text={text} />
        ))}
        <div style={STACKED}>{text}</div>
      </div>
    </div>
  );
};
