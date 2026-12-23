import type React from "react";
import { useContext, useLayoutEffect, useMemo } from "react";
import {
  type Aspect,
  type Catalogue,
  type EasingLibrary,
  type Element,
  LAYOUT_MODE,
  type Orientation,
  PRIMITIVE,
  propsForSize,
  type TokenValues,
} from "../../timeline";
import { useLayout } from "../layout";
import { TimeContext } from "../time";
import { PRIMITIVE_ADAPTERS } from "./adapters";
import { BindingContext, type CompositionScope, useBindingScope } from "./binding-context";
import { useCatalogue } from "./catalogue-context";
import { styleOf } from "./css";
import {
  childLayout,
  containerStyle,
  createFitShare,
  FitShareContext,
  inFlow,
  isAbsolute,
  layoutModeOf,
  type ParentLayout,
  ParentLayoutContext,
  placeElement,
  type SafeBox,
  type SizeRequest,
  sizeRequestOf,
  useParentLayout,
} from "./layout";
import type { Copy } from "./port";
import { copiesOf } from "./repeat";
import { resolveSettings, type Settings } from "./settings";
import { useElementStyle } from "./style-context";

type Env = {
  catalogue: Catalogue;
  tokens: TokenValues;
  easings: EasingLibrary;
  scope: CompositionScope;
  canvas: { aspect: Aspect; orientation: Orientation };
  safe: SafeBox;
};

type Resolved = { local: number; duration: number; active: boolean; settings: Settings };

/** An element at a frame of its parent: its own frame and span, and its settings after size overrides, keyframes and bindings. */
const resolveElement = (element: Element, frame: number, span: number, env: Env): Resolved => {
  const start = element.start ?? 0;
  const duration = element.duration ?? span - start;
  const local = frame - start;
  const props = propsForSize(element.props, element.overrides, env.canvas);
  const settings = resolveSettings({ ...element, props }, env.catalogue, {
    frame: local,
    tokens: env.tokens,
    easings: env.easings,
    binding: { ...env.scope, element: { frame: local, duration } },
  });
  return { local, duration, active: local >= 0 && local < duration, settings };
};

const withCopy = (env: Env, copy: Copy): Env => ({
  ...env,
  scope: { ...env.scope, item: copy.item, index: copy.index },
});

/** What each active child asks for in a row or column; a repeater in the flow counts once per copy. */
const sizeRequests = (
  children: readonly Element[],
  frame: number,
  span: number,
  env: Env,
): SizeRequest[] =>
  children.flatMap((child) => {
    const { active, settings, local, duration } = resolveElement(child, frame, span, env);
    if (!active || isAbsolute(settings)) return [];
    if (child.primitive !== PRIMITIVE.repeater) return [sizeRequestOf(settings)];
    return copiesOf(settings).flatMap((copy) =>
      sizeRequests(child.children ?? [], local - copy.delay, duration, withCopy(env, copy)),
    );
  });

const useEnv = (): Env => {
  const catalogue = useCatalogue();
  const { tokens, easings } = useElementStyle();
  const scope = useBindingScope();
  const { aspect, orientation, safe } = useLayout();
  return { catalogue, tokens, easings, scope, canvas: { aspect, orientation }, safe };
};

const ElementNode: React.FC<{ element: Element; frame: number; span: number }> = ({
  element,
  frame,
  span,
}) => {
  const env = useEnv();
  const parent = useParentLayout();
  const parentTime = useContext(TimeContext);
  const share = useMemo(createFitShare, []);
  useLayoutEffect(() => share.settle());
  const { active, settings, local, duration } = resolveElement(element, frame, span, env);
  if (!active) return null;
  const placed = placeElement(settings, parent, env.safe);
  const style = {
    ...placed.style,
    ...styleOf(settings),
    ...placed.after,
    ...containerStyle(settings),
  };
  const flowing = inFlow(settings, parent);
  const kids = element.children ?? [];
  const requests =
    layoutModeOf(settings) === LAYOUT_MODE.none ? [] : sizeRequests(kids, local, duration, env);
  const inner = childLayout(settings, placed, requests);
  const tree = (layout: ParentLayout, at: number) => (
    <ParentLayoutContext.Provider value={layout}>
      <FitShareContext.Provider value={share}>
        <ElementTree elements={kids} frame={at} span={duration} />
      </FitShareContext.Provider>
    </ParentLayoutContext.Provider>
  );
  const renderCopy = (copy: Copy) => {
    const origin = { x: inner.origin.x + copy.offset.x, y: inner.origin.y + copy.offset.y };
    const layout = flowing ? parent : { ...inner, origin };
    return (
      <BindingContext.Provider value={withCopy(env, copy).scope}>
        {tree(layout, local - copy.delay)}
      </BindingContext.Provider>
    );
  };
  const Adapter = PRIMITIVE_ADAPTERS[element.primitive];
  const view = (
    <Adapter
      element={element}
      settings={settings}
      size={placed.size}
      style={style}
      frame={local}
      flowing={flowing}
      renderCopy={renderCopy}
    >
      {kids.length > 0 && tree(inner, local)}
    </Adapter>
  );
  if (!parentTime) return view;
  return (
    <TimeContext.Provider value={{ ...parentTime, frame: local, durationInFrames: duration }}>
      {view}
    </TimeContext.Provider>
  );
};

/** Draws the elements active at `frame` (relative to their parent), first element at the bottom. */
export const ElementTree: React.FC<{
  elements: readonly Element[];
  frame: number;
  span: number;
}> = ({ elements, frame, span }) => (
  <>
    {elements.map((element) => (
      <ElementNode key={element.id} element={element} frame={frame} span={span} />
    ))}
  </>
);
