import { useCallback, useState, type ImgHTMLAttributes } from "react";
import { getImageSet, getSizedImage } from "@/lib/image-size";
import { cn } from "@/lib/utils";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet" | "onError"> & {
  src: string | undefined;
  widths: readonly number[];
  /** The first photo on a page loads before everything else. */
  isFirst?: boolean;
  onBroken?: () => void;
};

/** Photo in the size the screen needs, with a moving placeholder until it arrives. */
export function SmartImage({ src, widths, isFirst = false, className, alt = "", loading, onLoad, onBroken, ...rest }: Props) {
  const [doneSrc, setDoneSrc] = useState<string | undefined>();
  // A photo can finish or fail before React is listening, so the result is also read when it is attached.
  const checkDone = useCallback((image: HTMLImageElement | null) => {
    if (!image?.complete) return;
    setDoneSrc(src);
    if (image.naturalWidth === 0) onBroken?.();
    // onBroken is a new function on every render; only a new photo needs checking again.
  }, [src]);

  return (
    <img
      {...rest}
      ref={checkDone}
      src={getSizedImage(src, widths[Math.floor(widths.length / 2)])}
      srcSet={getImageSet(src, widths)}
      alt={alt}
      loading={loading ?? (isFirst ? "eager" : "lazy")}
      fetchPriority={isFirst ? "high" : undefined}
      decoding="async"
      onLoad={(event) => { setDoneSrc(src); onLoad?.(event); }}
      onError={() => { setDoneSrc(src); onBroken?.(); }}
      className={cn(className, doneSrc !== src && "skeleton")}
    />
  );
}
