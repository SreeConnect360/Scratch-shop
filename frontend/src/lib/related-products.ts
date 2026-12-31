import type { Product as StoredProduct } from "./data";
import { getGroupName, isInGroup } from "./product-groups";
import { isSoldOut } from "./size-stock";

type Product = StoredProduct & { categoriesList?: string[] };

export interface Suggestions {
  title: string;
  products: Product[];
}

const ROWS = 3;
const FEWEST = 4;

const isSame = (a: string | undefined, b: string | undefined): boolean => Boolean(a) && a?.toLowerCase() === b?.toLowerCase();

/**
 * Three rows of other pieces: the same brand, then similar ones, then more for the same shopper. No piece comes twice.
 * The app does the same in lib/features/products/related.dart; change both.
 */
export function suggestFor(product: Product | undefined, listed: readonly Product[], most = FEWEST): Suggestions[] {
  const others = listed.filter((other) => other.id !== product?.id);
  const sorted = [...others.filter((other) => !isSoldOut(other)), ...others.filter((other) => isSoldOut(other))];
  const share = Math.min(most, Math.max(FEWEST, Math.ceil(sorted.length / ROWS)));
  const taken = new Set<string>();
  const rows: Suggestions[] = [];

  const free = (fits: (other: Product) => boolean) => sorted.filter((other) => !taken.has(other.id) && fits(other));
  const add = (title: string, wanted: readonly Product[], isFilled = true) => {
    if (rows.length === ROWS) return;
    const chosen = wanted.slice(0, share);
    const products = isFilled ? [...chosen, ...free((other) => !chosen.includes(other)).slice(0, share - chosen.length)] : chosen;
    if (products.length === 0) return;
    products.forEach(({ id }) => taken.add(id));
    rows.push({ title, products });
  };

  if (product) {
    const isForSame = (other: Product) => isSame(other.gender, product.gender);
    const groups = [product.category, ...(product.categoriesList ?? [])].filter((name): name is string => Boolean(name?.trim())).map(getGroupName);
    add(`More from ${product.house}`, free((other) => isSame(other.house, product.house)), false);
    const similar = free((other) => groups.some((name) => isInGroup(other, name)) || isSame(other.type, product.type));
    add("You may also like", [...similar.filter(isForSame), ...similar.filter((other) => !isForSame(other))]);
    const forSame = free(isForSame);
    const whom = product.gender?.toLowerCase();
    if (forSame.length >= FEWEST && (whom === "women" || whom === "men")) add(`More for ${whom}`, forSame, false);
  }
  (product ? ["More to explore", "Popular pieces"] : ["You may like these instead", "More to explore", "Popular pieces"]).forEach((title) => add(title, []));
  return rows;
}
