import type { Product } from "./data";
import { formatRupees, getProductPricing } from "./product-pricing";

/** A lower price for the first few customers. The server counts them and charges the same price. */
export interface QuickOffer {
  id: string;
  price: number;
  limit: number;
  used: number;
}

/** What the product costs without its offer. Only the admin needs it. */
export interface UsualPrice {
  price: string;
  originalPrice?: string;
  discount?: number;
}

type Row = Record<string, unknown>;

export function readOffer(row: Row): QuickOffer | undefined {
  const price = Number(row.offer_price);
  const limit = Number(row.offer_limit);
  if (!row.offer_id || !(price > 0) || !(limit > 0)) return undefined;
  return { id: String(row.offer_id), price, limit, used: Math.max(0, Number(row.offer_used) || 0) };
}

export const placesLeft = ({ limit, used }: QuickOffer): number => Math.max(0, limit - used);

/** The product as shoppers see it: at the offer price while places are left, with the usual price struck through. */
export function withOffer<T extends Partial<Product>>(product: T, offer: QuickOffer | undefined): T {
  if (!offer) return product;
  const { priceValue, originalValue } = getProductPricing(product);
  const isRunning = placesLeft(offer) > 0 && offer.price < priceValue;
  if (!isRunning) return { ...product, offer };
  const before = originalValue ?? priceValue;
  return {
    ...product,
    offer,
    usual: { price: product.price, originalPrice: product.originalPrice, discount: product.discount },
    price: formatRupees(offer.price),
    originalPrice: formatRupees(before),
    discount: Math.round(((before - offer.price) / before) * 100),
  };
}

/** The product as it is stored, so that saving an edit never makes an offer price permanent. */
export function withoutOffer<T extends Partial<Product>>(product: T): T {
  const { offer: _offer, usual, ...stored } = product;
  return { ...stored, ...usual } as T;
}
