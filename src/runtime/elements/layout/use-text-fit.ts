import { type RefObject, useEffect, useId, useLayoutEffect, useRef } from "react";
import { fitFontSize, TEXT_FIT, type TextFit } from "../../../timeline";
import { hold, release } from "../../readiness";
import { useFitShare } from "./fit-share";

export type FitSettings = { mode: TextFit; base: number; min: number; shared: boolean };

/** Half a pixel of slack, as text boxes measure in fractions. */
const SLACK = 0.5;

const fitsBox = (box: HTMLElement) => {
  const content = box.firstElementChild;
  if (!(content instanceof HTMLElement)) return true;
  return (
    content.scrollHeight <= box.clientHeight + SLACK &&
    content.scrollWidth <= box.clientWidth + SLACK
  );
};

const setSize = (box: HTMLElement, size: number) => {
  box.style.fontSize = `${size}px`;
};

/**
 * Sizes the text so it fits its box, by trying sizes on the page before it paints.
 * Fits again once web fonts arrive, holding the frame until then.
 */
export const useTextFit = (box: RefObject<HTMLDivElement | null>, fit: FitSettings) => {
  const share = useFitShare();
  const id = useId();
  const refit = useRef<() => void>(() => undefined);
  const active = fit.mode !== TEXT_FIT.none;

  useLayoutEffect(() => {
    const node = box.current;
    if (!node || !active) return;
    refit.current = () => {
      const max = Math.max(fit.base, node.clientHeight);
      const size = fitFontSize({ mode: fit.mode, base: fit.base, min: fit.min, max }, (px) => {
        setSize(node, px);
        return fitsBox(node);
      });
      setSize(node, size);
      if (!fit.shared) return;
      share.join(id, { size, apply: (smallest) => setSize(node, smallest) });
      share.settle();
    };
    refit.current();
  });

  useEffect(() => {
    if (!active || typeof document === "undefined") return;
    const fonts = document.fonts;
    const again = () => refit.current();
    fonts.addEventListener("loadingdone", again);
    let handle: number | undefined = hold("text fit");
    const done = () => {
      if (handle === undefined) return;
      release(handle);
      handle = undefined;
    };
    fonts.ready.then(again).finally(done);
    return () => {
      fonts.removeEventListener("loadingdone", again);
      share.leave(id);
      done();
    };
  }, [active, share, id]);
};
