import type React from "react";
import { useMemo } from "react";
import type { Element, Point, Vars } from "../../timeline";
import { useTheme } from "../theme-context";
import { useVideoConfig } from "../time";
import { BindingContext } from "./binding-context";
import type { Size } from "./geometries";
import { createFitShare, FitShareContext, ParentLayoutContext, rootLayout } from "./layout";
import { useElementStyle } from "./style-context";
import { ElementTree } from "./tree";
import { varValuesAt } from "./variables";

/** A composition clip's element tree with its variables at this frame; `origin` is the clip box's top left on the canvas. */
export const Composition: React.FC<{
  elements: readonly Element[];
  vars: Vars | undefined;
  frame: number;
  span: number;
  size: Size;
  origin: Point;
}> = ({ elements, vars, frame, span, size, origin }) => {
  const { tokens, easings } = useElementStyle();
  const { fps } = useVideoConfig();
  const { locale } = useTheme();
  const share = useMemo(createFitShare, []);
  const scope = useMemo(
    () => ({
      vars: varValuesAt(vars, frame, { tokens, easings }),
      composition: { frame, duration: span },
      fps,
      locale,
    }),
    [vars, frame, span, fps, locale, tokens, easings],
  );
  const layout = rootLayout(size, origin);
  return (
    <BindingContext.Provider value={scope}>
      <ParentLayoutContext.Provider value={layout}>
        <FitShareContext.Provider value={share}>
          <ElementTree elements={elements} frame={frame} span={span} />
        </FitShareContext.Provider>
      </ParentLayoutContext.Provider>
    </BindingContext.Provider>
  );
};
