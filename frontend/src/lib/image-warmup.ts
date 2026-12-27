import {
  BANNER_WIDTHS,
  CARD_SIZES,
  CARD_WIDTHS,
  CLOTH_WIDTH,
  GALLERY_SIZES,
  GALLERY_WIDTHS,
  TILE_SIZES,
} from "./image-size";

/** One photo to fetch early, asked for exactly as the page will ask, so the saved copy is reused. */
export interface WarmPhoto {
  src: string;
  widths: readonly number[];
  sizes: string;
}

interface Banner {
  desktopImage?: string;
  mobileImage?: string;
  image?: string;
  coverImage?: string;
  banners?: Banner[];
}

interface WarmupSource {
  /** Homepage settings; every section that holds a photo is read. */
  layout: Record<string, any> | null | undefined;
  collections: { thumbnail?: string; hidden?: boolean; productIds?: string[] }[];
  products: { id?: string; image?: string; images?: string[]; status?: string }[];
}

/** Keeps a very large catalogue from using an unreasonable amount of data. */
export const MAX_WARM_PHOTOS = 300;

const photosOf = (product: WarmupSource["products"][number]): string[] =>
  product.images?.length ? product.images : product.image ? [product.image] : [];

const bannerPhotos = (section: Banner | null | undefined): string[] =>
  !section || typeof section !== "object"
    ? []
    : [
        section.desktopImage || section.mobileImage || section.coverImage || section.image,
        ...(Array.isArray(section.banners) ? section.banners.flatMap(bannerPhotos) : []),
      ].filter((src): src is string => Boolean(src?.trim()));

/** Every shop photo in the order shoppers are likely to need it: banners, cards, then product pages. */
export function getWarmPhotos({ layout, collections, products }: WarmupSource): WarmPhoto[] {
  const published = products.filter(({ status }) => !status || status.toUpperCase() === "PUBLISHED");
  const sections = Object.values(layout ?? {}).filter((section) => section?.enabled !== false);
  const covers = collections.flatMap(({ thumbnail, hidden }) => (thumbnail && !hidden ? [thumbnail] : []));
  const tiles: string[] = (layout?.categories?.items ?? []).flatMap((tile: Banner) => tile.image || []);
  const galleries = published.map(photosOf);

  const onRails = new Set(collections.flatMap(({ hidden, productIds }) => (hidden ? [] : (productIds ?? []))));
  const garments = published.filter(({ id }) => id && onRails.has(id)).flatMap((product) => photosOf(product).slice(0, 2));

  const asBanner = (src: string): WarmPhoto => ({ src, widths: BANNER_WIDTHS, sizes: "100vw" });
  const asCard = (src: string): WarmPhoto => ({ src, widths: CARD_WIDTHS, sizes: CARD_SIZES });
  const asGallery = (src: string): WarmPhoto => ({ src, widths: GALLERY_WIDTHS, sizes: GALLERY_SIZES });

  const ordered = [
    ...sections.flatMap(bannerPhotos).map(asBanner),
    ...tiles.map((src): WarmPhoto => ({ src, widths: CARD_WIDTHS, sizes: TILE_SIZES })),
    ...galleries.flatMap(([first]) => (first ? [asCard(first)] : [])),
    ...covers.map(asBanner),
    ...garments.map((src): WarmPhoto => ({ src, widths: [CLOTH_WIDTH], sizes: `${CLOTH_WIDTH}px` })),
    ...galleries.flatMap(([first]) => (first ? [asGallery(first)] : [])),
    ...galleries.flatMap(([, ...others]) => others.map(asGallery)),
  ];
  const unique = new Map(ordered.map((photo) => [`${photo.src}|${photo.sizes}`, photo]));
  return [...unique.values()].slice(0, MAX_WARM_PHOTOS);
}
