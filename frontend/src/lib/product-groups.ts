/** Shopper-facing categories. The admin may write the same kind of clothing in different ways. */
const GROUPS: { name: string; words: RegExp }[] = [
  { name: "T-Shirts", words: /\b(t[- ]?shirts?|tees?)\b/i },
  { name: "Shirts", words: /\bshirts?\b/i },
  { name: "Hoodies", words: /\b(hoodies?|sweatshirts?)\b/i },
  { name: "Bottoms", words: /\b(bottoms?|pants?|cargos?|trousers?|jeans?|joggers?|shorts|skirts?)\b/i },
  { name: "Dresses", words: /\b(dress|dresses|gowns?|couture)\b/i },
  { name: "Tops", words: /\b(tops?|blouses?)\b/i },
];

interface GroupedProduct {
  category?: string;
  categoriesList?: string[];
  gender?: string;
}

/** "Pants", "Cargos" and "Bottoms" are one group, "Hoodie" and "Hoodies" another. Unknown names stay as written. */
export function getGroupName(category: string): string {
  const text = category.trim();
  const group = GROUPS.find(({ words }) => words.test(text));
  return group?.name ?? text.charAt(0).toUpperCase() + text.slice(1);
}

function getGroups(product: GroupedProduct): string[] {
  return [product.category, ...(product.categoriesList ?? [])]
    .filter((name): name is string => typeof name === "string" && name.trim() !== "")
    .map(getGroupName);
}

export const isInGroup = (product: GroupedProduct, category: string): boolean =>
  getGroups(product).includes(getGroupName(category));

/** Unisex pieces are for everyone, so they show under both women and men. */
export const isForGender = (product: GroupedProduct, gender: string): boolean =>
  gender === "All" || product.gender === gender || product.gender === "Unisex";

/** Only groups that have something in them, the fullest first. */
export function listGroups(products: readonly GroupedProduct[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  products.forEach((product) => new Set(getGroups(product)).forEach((name) => counts.set(name, (counts.get(name) ?? 0) + 1)));
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
