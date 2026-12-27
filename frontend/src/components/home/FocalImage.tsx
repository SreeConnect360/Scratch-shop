import { useCallback, useState } from "react";
import { cn } from "@/lib/utils";

type Framing = { focalX?: number; focalY?: number; scale?: number };

type Props = {
  src: string;
  /** Shown when the first photo is missing or its link no longer works. */
  fallbackSrc?: string;
  alt?: string;
  /** The part of the photo an admin chose to keep in view. */
  framing?: Framing;
  isEager?: boolean;
  className?: string;
};

/** Photo filling its box, framed the way the admin set it. Hover zoom goes on a wrapper, not here. */
export function FocalImage({ src, fallbackSrc, alt = "", framing = {}, isEager = false, className }: Props) {
  const position = `${framing.focalX ?? 50}% ${framing.focalY ?? 50}%`;
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  // A photo can fail before React is listening, so its result is also read when it is attached.
  const checkLoaded = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth === 0) setBrokenSrc(src);
  }, [src]);
  const shownSrc = src && src !== brokenSrc ? src : fallbackSrc;
  if (!shownSrc) return null;

  return (
    <img
      ref={checkLoaded}
      src={shownSrc}
      onError={() => setBrokenSrc(src)}
      alt={alt}
      loading={isEager ? "eager" : "lazy"}
      fetchPriority={isEager ? "high" : undefined}
      className={cn("absolute inset-0 h-full w-full object-cover", className)}
      style={{
        objectPosition: position,
        transformOrigin: position,
        scale: framing.scale && framing.scale > 1 ? framing.scale : undefined,
      }}
    />
  );
}
