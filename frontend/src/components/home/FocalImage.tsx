import { useState } from "react";
import { SmartImage } from "@/components/shop/SmartImage";
import { BANNER_WIDTHS } from "@/lib/image-size";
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
  widths?: readonly number[];
  sizes?: string;
  className?: string;
};

/** Photo filling its box, framed the way the admin set it. Hover zoom goes on a wrapper, not here. */
export function FocalImage({ src, fallbackSrc, alt = "", framing = {}, isEager = false, widths = BANNER_WIDTHS, sizes = "100vw", className }: Props) {
  const position = `${framing.focalX ?? 50}% ${framing.focalY ?? 50}%`;
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const shownSrc = src && src !== brokenSrc ? src : fallbackSrc;
  if (!shownSrc) return null;

  return (
    <SmartImage
      src={shownSrc}
      widths={widths}
      sizes={sizes}
      isFirst={isEager}
      alt={alt}
      onBroken={() => setBrokenSrc(src)}
      className={cn("absolute inset-0 h-full w-full object-cover", className)}
      style={{
        objectPosition: position,
        transformOrigin: position,
        scale: framing.scale && framing.scale > 1 ? framing.scale : undefined,
      }}
    />
  );
}
