import { getProductSlug } from "@/lib/slug";

/** Every garment is a live 3D object with its own photo, so one rail holds a sensible number. */
export const MAX_RAIL_ITEMS = 24;

export interface RailProduct {
  id: string;
  slug: string;
  name: string;
  house: string;
  image: string;
  /** The product's second photo, shown on the reverse of the cloth. */
  reverseImage: string | null;
  price: string;
  /** Struck-through price, or null when the product is not discounted. */
  originalPrice: string | null;
  /** Sizes with stock recorded in the admin, in the admin's order. Empty when none are. */
  sizes: { name: string; available: boolean }[];
}

export interface RailCollection {
  id: string;
  name: string;
  productIds?: string[];
}

const toNumber = (value: unknown) => Number(String(value ?? "").replace(/[^0-9]/g, ""));

const withRupee = (value: unknown) => {
  const clean = String(value ?? "").trim();
  if (!clean) return "";
  return clean.startsWith("₹") ? clean : `₹${clean}`;
};

/** Same rules as the product cards: an explicit original price wins over a discount percentage. */
export function getRailPrice(p: any): { price: string; originalPrice: string | null } {
  if (p.originalPrice && p.originalPrice !== p.price) {
    return { price: withRupee(p.price), originalPrice: withRupee(p.originalPrice) };
  }
  const listed = toNumber(p.price);
  if (p.discount && listed) {
    const discounted = Math.round(listed * (1 - Number(p.discount) / 100));
    return { price: `₹${discounted.toLocaleString()}`, originalPrice: withRupee(p.price) };
  }
  return { price: withRupee(p.price), originalPrice: null };
}

export function toRailProduct(p: any): RailProduct | null {
  const gallery = [p.image || p.img, ...(Array.isArray(p.images) ? p.images : [])].filter(
    (src): src is string => typeof src === "string" && src.length > 0,
  );
  const photos = [...new Set(gallery)];
  if (photos.length === 0) return null;
  return {
    id: p.id,
    slug: getProductSlug(p) || p.id,
    name: p.name || "Untitled piece",
    house: p.house || p.brand || "",
    image: photos[0],
    reverseImage: photos[1] ?? null,
    ...getRailPrice(p),
    sizes: getRecordedSizes(p),
  };
}

/**
 * The catalogue fills in S, M and L for products saved without sizes. Only a size with its own
 * stock figure is real, so that is what decides.
 */
export function getRecordedSizes(p: any): RailProduct["sizes"] {
  const stock: Record<string, unknown> = p.stockPerSize || {};
  const names: string[] = Array.isArray(p.sizes) ? p.sizes : [];
  return names
    .filter((name) => stock[name] !== undefined && stock[name] !== null)
    .map((name) => ({ name, available: Number(stock[name]) > 0 }));
}

/** The collection's published products, in the order the admin arranged. */
export function selectRailProducts(collection: RailCollection, products: any[]): RailProduct[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return [...new Set(collection.productIds || [])]
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map(toRailProduct)
    .filter((p): p is RailProduct => p !== null)
    .slice(0, MAX_RAIL_ITEMS);
}
