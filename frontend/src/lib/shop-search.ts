import { getProductPricing } from "./product-pricing";
import { isForGender, isInGroup } from "./product-groups";
import { sortSizes } from "./stock-table";

/**
 * Understands words like "blue shirt under 1500", also with small typing mistakes. The app answers the same
 * (lib/data/rules/shop_filter.dart there): change both, and its parity test tells when they differ.
 */

interface SearchedProduct {
  id: string;
  name?: string;
  house?: string;
  brand?: string;
  category?: string;
  categoriesList?: string[];
  gender?: string;
  type?: string;
  color?: string;
  material?: string;
  fabric?: string;
  tag?: string;
  tags?: string[];
  sizes?: string[];
  description?: string;
  price?: unknown;
  originalPrice?: unknown;
  discount?: unknown;
}

export type WishTag = "New" | "Trending" | "Bestsellers";
export type WishPart = "gender" | "categories" | "size" | "color" | "price" | "discount" | "tag";

export interface SpokenWish {
  gender: "Women" | "Men" | "Unisex" | null;
  categories: string[];
  size: string | null;
  maxPrice: number | null;
  minDiscount: number | null;
  color: string | null;
  tag: WishTag | null;
  /** What is left has to appear in the piece itself. */
  words: string[];
}

export const COLORS = [
  "black", "white", "red", "blue", "green", "pink", "yellow", "orange", "grey", "purple", "gold", "silver", "brown", "beige", "navy", "khaki",
  "maroon", "cream", "olive", "peach", "mustard", "teal", "lavender",
] as const;

const FILLER = /\b(show|me|find|get|please|i|want|search|for|a|an|the|look|display|view|products?|related|to|items?|matching|clothes|with|in|and|sizes?)\b/g;
const CATEGORY_WORDS: readonly [string, RegExp][] = [
  ["T-Shirts", /\b(t[- ]?shirts?|tees?)\b/],
  ["Shirts", /\bshirts?\b/],
  ["Hoodies", /\b(hoodies?|sweatshirts?)\b/],
  ["Bottoms", /\b(bottoms?|pants?|trousers?|skirts?)\b/],
  ["Dresses", /\b(dress|dresses|gowns?|couture)\b/],
  ["Tops", /\b(tops?|blouses?)\b/],
];
/** Words the search knows besides those of the products, so a slip in one of them can be put right. */
const KNOWN_WORDS = [
  "tshirt", "tshirts", "shirt", "shirts", "hoodie", "hoodies", "sweatshirt", "bottoms", "pants", "trousers", "skirt", "skirts", "dress", "dresses", "gown",
  "tops", "blouse", "jeans", "women", "womens", "ladies", "girls", "mens", "boys", "unisex", "under", "below", "less", "than", "budget", "discount", "latest",
  "arrivals", "trending", "popular", "best", "seller", "sellers", "selling", "show", "find", "please", "want", "search", "look", "display", "view", "product", "products",
  "related", "item", "items", "matching", "clothes", "with", ...COLORS,
];

export function readWish(text: string): SpokenWish {
  let rest = ` ${text.toLowerCase().replace(/['’]s\b/g, "")} `;
  const take = (pattern: RegExp, group = 0): string | null => {
    const match = pattern.exec(rest);
    if (!match) return null;
    rest = `${rest.slice(0, match.index)} ${rest.slice(match.index + match[0].length)}`;
    return match[group];
  };
  const price = take(/\b(?:under|below|less than|max|budget)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*)/, 1) ?? take(/(?:rs\.?|inr|₹)\s*(\d[\d,]*)/, 1);
  const discount = take(/\b(\d+)\s*%\s*(?:off|discount)?/, 1);
  const isForWomen = take(/\b(women|womens|woman|lady|ladies|girls?|females?)\b/) !== null;
  const isForMen = !isForWomen && take(/\b(mens?|man|gentlemen|boys?|males?)\b/) !== null;
  const isUnisex = !isForWomen && !isForMen && take(/\bunisex\b/) !== null;
  const categories = CATEGORY_WORDS.filter(([, words]) => take(words) !== null).map(([name]) => name);
  const tag: WishTag | null = take(/\b(new|latest|arrivals?)\b/) !== null
    ? "New"
    : take(/\b(trend|trending|popular|hot)\b/) !== null
      ? "Trending"
      : take(/\b(best ?sellers?|best selling|best)\b/) !== null ? "Bestsellers" : null;
  if (tag === "New") take(/\barrivals?\b/);
  const color = take(new RegExp(`\\b(${COLORS.join("|")}|gray|noir)\\b`));
  const size = take(/\b(xs|s|m|l|xl|2xl|3xl|4xl|xxl|xxxl|xxxxl)\b/);
  return {
    gender: isForWomen ? "Women" : isForMen ? "Men" : isUnisex ? "Unisex" : null,
    categories,
    size: size?.toUpperCase() ?? null,
    maxPrice: price === null ? null : Number(price.replace(/,/g, "")),
    minDiscount: discount === null ? null : Number(discount),
    color: color === "gray" ? "grey" : color === "noir" ? "black" : color,
    tag,
    words: rest.replace(FILLER, " ").split(/\s+/).filter(Boolean),
  };
}

/** The same wish in words, without one part. Reading it again gives everything but that part. */
export function withoutPart({ gender, categories, size, maxPrice, minDiscount, color, tag, words }: SpokenWish, part: WishPart): string {
  return [
    part !== "gender" && gender?.toLowerCase(),
    part !== "color" && color,
    ...(part === "categories" ? [] : categories.map((name) => name.toLowerCase())),
    part !== "size" && size?.toLowerCase(),
    part !== "tag" && tag && { New: "new", Trending: "trending", Bestsellers: "best sellers" }[tag],
    part !== "discount" && minDiscount !== null && `${minDiscount}% off`,
    ...words,
    part !== "price" && maxPrice !== null && `under ${maxPrice}`,
  ].filter(Boolean).join(" ");
}

/** Typing slips between two words; two swapped letters are one slip. Stops counting past the limit. */
export function countSlips(one: string, other: string, limit: number): number {
  if (Math.abs(one.length - other.length) > limit) return limit + 1;
  let before: number[] = [];
  let last = Array.from({ length: other.length + 1 }, (_, index) => index);
  for (let i = 1; i <= one.length; i++) {
    const row = [i];
    for (let j = 1; j <= other.length; j++) {
      const isSame = one[i - 1] === other[j - 1];
      let slips = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (isSame ? 0 : 1));
      if (i > 1 && j > 1 && one[i - 1] === other[j - 2] && one[i - 2] === other[j - 1]) slips = Math.min(slips, before[j - 2] + 1);
      row.push(slips);
    }
    before = last;
    last = row;
  }
  return last[other.length];
}

const slipsAllowed = (word: string): number => (word.length < 4 ? 0 : word.length < 8 ? 1 : 2);
const wordsOf = (text: string): string[] => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

const textOf = (product: SearchedProduct): string =>
  [product.name, product.house, product.brand, product.category, product.type, product.color, product.material || product.fabric, ...(product.tags ?? []), ...(product.sizes ?? [])]
    .filter(Boolean).join(" ").toLowerCase();

/** Puts typing slips right with words the shop knows. Words it knows already, short ones and numbers stay. */
export function correctWords(query: string, products: readonly SearchedProduct[]): string {
  const known = new Set([...KNOWN_WORDS, ...products.flatMap((product) => wordsOf(textOf(product)))]);
  return query.split(/(\s+)/).map((typed) => {
    const word = typed.toLowerCase();
    const limit = slipsAllowed(word);
    if (limit === 0 || !/^[a-z]+$/.test(word) || known.has(word) || [...known].some((other) => other.startsWith(word))) return typed;
    let best = typed;
    let fewest = limit + 1;
    for (const other of known) {
      if (other.length < 3 || other[0] !== word[0]) continue;
      const slips = countSlips(word, other, limit);
      if (slips < fewest) {
        fewest = slips;
        best = other;
      }
    }
    return best;
  }).join("");
}

/** Short words have to stand alone: "s" is not in "shirt". A plural also finds the singular. */
function mentions(text: string, words: ReadonlySet<string>, word: string): boolean {
  if (word.length <= 2) return words.has(word);
  return text.includes(word) || (word.length > 3 && word.endsWith("s") && text.includes(word.slice(0, -1)));
}

export function hasColor(product: SearchedProduct, color: string): boolean {
  const text = `${product.name ?? ""} ${product.color ?? ""}`.toLowerCase();
  return text.includes(color) || (color === "grey" && text.includes("gray")) || (color === "black" && text.includes("noir"));
}

/** Which parts of the wish a piece answers. Tags like "new" order the list and are not counted. */
function answersOf(product: SearchedProduct, wish: SpokenWish): boolean[] {
  const text = textOf(product);
  const words = new Set(wordsOf(text));
  const { priceValue, percentOff } = getProductPricing(product);
  return [
    ...(wish.gender ? [isForGender(product, wish.gender)] : []),
    ...(wish.categories.length > 0 ? [wish.categories.some((name) => isInGroup(product, name))] : []),
    ...(wish.size ? [(product.sizes ?? []).includes(wish.size)] : []),
    ...(wish.color ? [hasColor(product, wish.color)] : []),
    ...(wish.maxPrice !== null ? [priceValue <= wish.maxPrice] : []),
    ...(wish.minDiscount !== null ? [percentOff >= wish.minDiscount] : []),
    ...wish.words.map((word) => mentions(text, words, word)),
  ];
}

export const matchesWish = (product: SearchedProduct, wish: SpokenWish): boolean => answersOf(product, wish).every(Boolean);

export interface SearchResult<T> {
  /** Pieces that have everything that was asked for. */
  exact: T[];
  /** Others that come close, the closest first. */
  near: T[];
  /** The words that were searched when a typing slip was put right. */
  corrected: string | null;
}

export function searchProducts<T extends SearchedProduct>(products: readonly T[], query: string): SearchResult<T> {
  const read = correctWords(query, products);
  const wish = readWish(read);
  const looksFor = (product: T) =>
    wish.categories.some((name) => isInGroup(product, name)) || (wish.color !== null && hasColor(product, wish.color))
    || wish.words.some((word) => word.length > 2 && `${textOf(product)} ${product.description ?? ""}`.toLowerCase().includes(word));
  const rated = products.map((product) => {
    const answers = answersOf(product, wish);
    return { product, isExact: answers.every(Boolean), score: answers.filter(Boolean).length };
  });
  return {
    exact: rated.filter(({ isExact }) => isExact).map(({ product }) => product),
    near: rated.filter(({ product, isExact }) => !isExact && looksFor(product)).sort((a, b) => b.score - a.score).map(({ product }) => product),
    corrected: read.toLowerCase() === query.toLowerCase() ? null : read,
  };
}

/** What the filter panel offers. */
export interface ShopChoices {
  sizes: string[];
  colors: string[];
  minPrice: number | null;
  maxPrice: number | null;
  isInStockOnly: boolean;
}

export const NO_CHOICES: ShopChoices = { sizes: [], colors: [], minPrice: null, maxPrice: null, isInStockOnly: false };

export const countChoices = ({ sizes, colors, minPrice, maxPrice, isInStockOnly }: ShopChoices): number =>
  Number(sizes.length > 0) + Number(colors.length > 0) + Number(minPrice !== null || maxPrice !== null) + Number(isInStockOnly);

export function matchesChoices(product: SearchedProduct, { sizes, colors, minPrice, maxPrice }: ShopChoices): boolean {
  const { priceValue } = getProductPricing(product);
  return (sizes.length === 0 || sizes.some((size) => (product.sizes ?? []).includes(size)))
    && (colors.length === 0 || colors.some((color) => hasColor(product, color)))
    && (minPrice === null || priceValue >= minPrice) && (maxPrice === null || priceValue <= maxPrice);
}

/** Letter sizes for tops and dresses, number sizes for trousers and jeans. */
export function listSizes(products: readonly SearchedProduct[]): { tops: string[]; bottoms: string[] } {
  const all = sortSizes(products.flatMap(({ sizes }) => sizes ?? []));
  return { tops: all.filter((size) => !/^\d+$/.test(size)), bottoms: all.filter((size) => /^\d+$/.test(size)) };
}

export const listColors = (products: readonly SearchedProduct[]): string[] =>
  COLORS.filter((color) => products.some((product) => hasColor(product, color)));

