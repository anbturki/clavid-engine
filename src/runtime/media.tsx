import React, { useLayoutEffect, useRef } from "react";
import { hold, release } from "./readiness";

/** An <img> that holds the frame until it has loaded and decoded. */
export const Img = React.forwardRef<HTMLImageElement, React.ImgHTMLAttributes<HTMLImageElement>>(
  ({ src, ...rest }, forwarded) => {
    const local = useRef<HTMLImageElement>(null);
    useLayoutEffect(() => {
      const img = local.current;
      if (!img || !src) return;
      const handle = hold(`image ${src}`);
      const done = () => release(handle);
      img
        .decode()
        .catch(() => undefined)
        .finally(done);
      return done;
    }, [src]);
    return (
      <img
        ref={(node) => {
          local.current = node;
          if (typeof forwarded === "function") forwarded(node);
          else if (forwarded) forwarded.current = node;
        }}
        src={src}
        alt=""
        {...rest}
      />
    );
  },
);
Img.displayName = "Img";
