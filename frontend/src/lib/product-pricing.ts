/** The one place that decides what a product costs and whether it is really discounted. */
export interface ProductPricing {
  price: string;
  priceValue: number;
  /** Struck-through price. Null unless it is higher than the selling price. */
  originalPrice: string | null;
  originalValue: number | null;
  percentOff: number;
}

interface PricedProduct {
  price?: unknown;
  originalPrice?: unknown;
  discount?: unknown;
}

const toNumber = (value: unknown): number => Number(String(value ?? "").replace(/[^0-9.]/g, "")) || 0;

export const formatRupees = (value: number): string => `₹${value.toLocaleString("en-IN")}`;

/** An explicit original price wins over a discount percentage. */
export function getProductPricing(product: PricedProduct, discountPercent?: number): ProductPricing {
  const listed = toNumber(product.price);
  const recordedOriginal = toNumber(product.originalPrice);
  const percent = discountPercent || Number(product.discount) || 0;

  const hasRecordedOriginal = recordedOriginal > 0 && recordedOriginal !== listed;
  const priceValue =
    !hasRecordedOriginal && percent > 0 ? Math.round(listed * (1 - percent / 100)) : listed;
  const candidate = hasRecordedOriginal ? recordedOriginal : listed;
  const originalValue = candidate > priceValue ? candidate : null;

  return {
    price: formatRupees(priceValue),
    priceValue,
    originalPrice: originalValue === null ? null : formatRupees(originalValue),
    originalValue,
    percentOff:
      originalValue === null ? 0 : Math.round(((originalValue - priceValue) / originalValue) * 100),
  };
}
