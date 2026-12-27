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
export const CARD_SIZES = "(max-width: 640px) 62vw, 280px";
