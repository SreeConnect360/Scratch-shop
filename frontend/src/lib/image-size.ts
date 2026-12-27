const RESIZABLE_HOST = "images.unsplash.com";
const QUALITY = "70";

/** Asks the photo host for a copy of this width. Photos from other hosts are returned as they are. */
export function getSizedImage(url: string | undefined, width: number): string {
  if (!url?.includes(RESIZABLE_HOST)) return url ?? "";
  try {
    const address = new URL(url);
    const params = address.searchParams;
    const [oldWidth, oldHeight] = [Number(params.get("w")), Number(params.get("h"))];
    if (oldWidth > 0 && oldHeight > 0) params.set("h", String(Math.round((oldHeight / oldWidth) * width)));
    params.set("w", String(width));
    params.set("q", QUALITY);
    params.set("auto", "format");
    return address.toString();
  } catch {
    return url;
  }
}

/** Lets the browser choose the smallest copy that still looks sharp on its screen. */
export function getImageSet(url: string | undefined, widths: readonly number[]): string | undefined {
  if (!url?.includes(RESIZABLE_HOST)) return undefined;
  return widths.map((width) => `${getSizedImage(url, width)} ${width}w`).join(", ");
}

export const CARD_WIDTHS = [240, 360, 480, 720] as const;
export const BANNER_WIDTHS = [640, 960, 1280, 1920] as const;
/** Product page, and the same photo opened full screen. */
export const GALLERY_WIDTHS = [480, 720, 960, 1280] as const;
export const VIEWER_WIDTHS = [960, 1600, 2400] as const;
/** The 3D clothes rail prints this copy on the cloth. */
export const CLOTH_WIDTH = 768;
export const CARD_SIZES = "(max-width: 767px) 38vw, 280px";
export const TILE_SIZES = "(max-width: 767px) 48vw, 300px";
export const GALLERY_SIZES = "(max-width: 1023px) 94vw, 560px";
