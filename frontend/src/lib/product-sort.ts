import { getProductPricing } from "./product-pricing";
import { isSoldOut } from "./size-stock";

export const SORT_OPTIONS = [
  { id: "featured", label: "Featured" },
  { id: "price-low", label: "Price: low to high" },
  { id: "price-high", label: "Price: high to low" },
  { id: "discount", label: "Biggest discount" },
] as const;

export type SortId = (typeof SORT_OPTIONS)[number]["id"];

type SortableProduct = Parameters<typeof getProductPricing>[0] & Parameters<typeof isSoldOut>[0];

/** "Featured" keeps the order set in the admin. */
export function arrangeProducts<T extends NonNullable<SortableProduct>>(
  products: T[],
  sort: SortId,
  isInStockOnly: boolean,
): T[] {
  const visible = isInStockOnly ? products.filter((product) => !isSoldOut(product)) : products;
  if (sort === "featured") return visible;
  const getScore = (product: T) => {
    const { priceValue, percentOff } = getProductPricing(product);
    if (sort === "price-low") return priceValue;
    return sort === "price-high" ? -priceValue : -percentOff;
  };
  return [...visible].sort((a, b) => getScore(a) - getScore(b));
}
