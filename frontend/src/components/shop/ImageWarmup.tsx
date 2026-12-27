import { useEffect } from "react";
import { getImageSet, getSizedImage } from "@/lib/image-size";
import { getWarmPhotos, type WarmPhoto } from "@/lib/image-warmup";
import { usePortal } from "@/lib/portal-state";

const AT_ONCE = 4;
/** The page being looked at gets the connection to itself first. */
const START_AFTER_MS = 1500;

const fetched = new Set<string>();

type Connection = { saveData?: boolean; effectiveType?: string };

/** Shoppers who asked to save data, or who are on a very slow line, only get what they open. */
function canUseData(): boolean {
  const { connection } = navigator as Navigator & { connection?: Connection };
  return !connection?.saveData && !connection?.effectiveType?.includes("2g");
}

function fetchPhoto({ src, widths, sizes }: WarmPhoto): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve();
    // A photo that fails here is simply asked for again when it is shown.
    image.onerror = () => resolve();
    image.fetchPriority = "low";
    image.decoding = "async";
    // The 3D rail may only use photos fetched this way, and ordinary images can reuse them too.
    if (widths.length === 1) image.crossOrigin = "anonymous";
    image.sizes = sizes;
    image.srcset = getImageSet(src, widths) ?? "";
    image.src = getSizedImage(src, widths[Math.floor(widths.length / 2)]);
  });
}

/** Quietly downloads the shop's photos in the background, so pages opened next show them at once. */
export function ImageWarmup() {
  const { state } = usePortal();
  const { homepageLayout: layout, buckets, products } = state;

  useEffect(() => {
    if (!products?.length || !canUseData()) return;
    let isStopped = false;
    const waiting = getWarmPhotos({ layout, collections: buckets ?? [], products }).filter(
      ({ src, sizes }) => !fetched.has(src + sizes),
    );
    const work = async () => {
      while (!isStopped && waiting.length > 0) {
        const photo = waiting.shift();
        if (!photo) return;
        fetched.add(photo.src + photo.sizes);
        await fetchPhoto(photo);
      }
    };
    const start = () => {
      if (!isStopped) for (let i = 0; i < AT_ONCE; i++) void work();
    };
    let timer: ReturnType<typeof setTimeout>;
    const startSoon = () => {
      timer = setTimeout(start, START_AFTER_MS);
    };
    if (document.readyState === "complete") startSoon();
    else window.addEventListener("load", startSoon, { once: true });
    return () => {
      isStopped = true;
      clearTimeout(timer);
      window.removeEventListener("load", startSoon);
    };
  }, [layout, buckets, products]);

  return null;
}
