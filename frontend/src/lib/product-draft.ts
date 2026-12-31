export { isListed as isPublished } from "./bag";
import type { Product } from "./data";
import {
  readFacts, writeKeywords, writeSearchDescription, writeSearchTitle, writeSpecifications, type DescribedProduct,
} from "./product-facts";
import { withoutOffer } from "./quick-offer";
import { getStockRow, parseUnits, sortSizes } from "./stock-table";

export interface SizeDraft {
  size: string;
  /** Text in the box, so an unfinished number is not turned into 0. */
  units: string;
}

/** A product as the owner edits it: plain numbers as text, and nothing filled in on their behalf. */
export interface ProductDraft {
  /** The saved product this came from, so fields the form does not show survive a save. */
  source?: Product;
  key: string;
  name: string;
  brand: string;
  description: string;
  category: string;
  gender: Product["gender"];
  /** What the customer pays. */
  price: string;
  /** The higher price shown struck through; empty when there is no discount. */
  oldPrice: string;
  photos: string[];
  sizes: SizeDraft[];
  color: string;
  fabric: string;
  type: string;
  badge: string;
  sku: string;
  storyTitle: string;
  story: string;
  details: string;
  seoTitle: string;
  seoDescription: string;
  /** Shoppers may pay for it in cash when it arrives. */
  codEnabled: boolean;
  /** Cards show the percentage beside the price. */
  showCardDiscount: boolean;
}

export type DraftField = "name" | "price" | "oldPrice" | "category" | "photos" | "sizes";
export type DraftProblems = Partial<Record<DraftField, string>>;

const DEFAULT_BRAND = "ReeVibes";
const MAX_PRICE = 10_000_000;

export function parseMoney(value: unknown): number {
  const amount = Number(String(value ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(amount) ? amount : 0;
}

export const formatPrice = (amount: number): string => `₹${amount.toLocaleString("en-IN")}`;

const newSku = (): string => `RV-${Date.now().toString(36).slice(-6).toUpperCase()}`;
let nextKey = 0;
const newKey = (): string => `draft-${(nextKey += 1)}`;

export function createBlankDraft(): ProductDraft {
  return {
    key: newKey(), name: "", brand: DEFAULT_BRAND, description: "", category: "", gender: "Women", price: "", oldPrice: "",
    photos: [], sizes: ["S", "M", "L", "XL"].map((size) => ({ size, units: "" })), color: "", fabric: "", type: "", badge: "",
    sku: newSku(), storyTitle: "", story: "", details: "", seoTitle: "", seoDescription: "",
    codEnabled: false,
    showCardDiscount: true,
  };
}

/** The usual price is edited, not the offer's, so ending an offer brings back the right one. */
export function toDraft(shown: Product): ProductDraft {
  const product = withoutOffer(shown);
  const price = parseMoney(product.price);
  const oldPrice = parseMoney(product.originalPrice);
  const photos = product.images?.filter(Boolean) ?? [];
  return {
    source: product,
    key: product.id,
    name: product.name ?? "",
    brand: product.house ?? "",
    description: product.description ?? "",
    category: product.category ?? "",
    gender: product.gender ?? "Unisex",
    price: price ? String(price) : "",
    oldPrice: oldPrice > price ? String(oldPrice) : "",
    photos: photos.length > 0 ? photos : [product.image].filter(Boolean),
    sizes: getStockRow(product).map(({ size, units }) => ({ size, units: String(units) })),
    color: product.color ?? "",
    fabric: product.material || product.fabric || "",
    type: product.type ?? "",
    badge: product.tag ?? "",
    sku: product.sku ?? "",
    storyTitle: product.overviewTitle ?? "",
    story: (product as { details?: string }).details ?? "",
    details: product.productInfo ?? "",
    seoTitle: product.seoTitle ?? "",
    seoDescription: product.seoDescription ?? "",
    codEnabled: Boolean(product.codEnabled),
    showCardDiscount: product.showCardDiscount !== false,
  };
}

const DEFAULT_GENDER: Product["gender"] = "Women";

/**
 * Fills what the title and the description say: colour, fabric, category, who it is for, care and specifications, and
 * the search result. It replaces only its own words and empty boxes; anything the owner wrote stays. With `isForced`
 * the care and search texts are written again even over the owner's.
 */
export function fillFromText(before: ProductDraft, after: ProductDraft, categories: readonly string[], isForced = false): ProductDraft {
  const old = readFacts(before.name, before.description, categories);
  const now = readFacts(after.name, after.description, categories);
  const follow = (current: string, was: string, is: string) => (current.trim() === "" || current === was ? is || (current === was ? "" : current) : current);
  const isNew = !after.source;
  const facts: ProductDraft = {
    ...after,
    color: follow(after.color, old.color, now.color),
    fabric: follow(after.fabric, old.fabric, now.fabric),
    category: follow(after.category, old.category, now.category),
    gender: isNew && now.gender && after.gender === (old.gender || DEFAULT_GENDER) ? now.gender : after.gender,
  };
  const rewrite = (current: string, write: (product: DescribedProduct) => string) =>
    isForced || current.trim() === "" || current === write(before) ? write(facts) : current;
  return {
    ...facts,
    details: rewrite(facts.details, writeSpecifications),
    seoTitle: rewrite(facts.seoTitle, writeSearchTitle),
    seoDescription: rewrite(facts.seoDescription, writeSearchDescription),
  };
}

const isWebLink = (text: string): boolean => /^https?:\/\/\S+$/i.test(text) || text.startsWith("/");

/** What stops this product from being saved, by field. Empty when it is ready. */
export function getDraftProblems(draft: ProductDraft): DraftProblems {
  const price = parseMoney(draft.price);
  const oldPrice = parseMoney(draft.oldPrice);
  const names = draft.sizes.map(({ size }) => size.trim().toUpperCase());
  const found: [DraftField, string | false][] = [
    ["name", !draft.name.trim() && "Enter a product name."],
    ["price", !(price > 0 && price <= MAX_PRICE) && "Enter the selling price in rupees."],
    ["oldPrice", draft.oldPrice.trim() !== "" && oldPrice <= price && "The old price must be higher than the selling price."],
    ["category", !draft.category.trim() && "Choose a category."],
    ["photos", draft.photos.length === 0 ? "Add at least one photo." : !draft.photos.every(isWebLink) && "One of the photo links is not a web address."],
    ["sizes", draft.sizes.length === 0
      ? "Add at least one size."
      : new Set(names).size !== names.length
        ? "The same size is listed twice."
        : draft.sizes.some(({ units }) => units.trim() !== "" && parseUnits(units) === null) && "Units must be whole numbers from 0."],
  ];
  return Object.fromEntries(found.filter(([, message]) => message)) as DraftProblems;
}

/** The product to store. `isLive` decides whether shoppers see it. */
export function finalizeDraft(draft: ProductDraft, isLive: boolean): Omit<Product, "id"> {
  const price = parseMoney(draft.price);
  const oldPrice = Math.max(parseMoney(draft.oldPrice), price);
  const units = new Map(draft.sizes.map(({ size, units: text }) => [size.trim(), parseUnits(text) ?? 0]));
  const sizes = sortSizes([...units.keys()]);
  const stockPerSize = Object.fromEntries(sizes.map((size) => [size, units.get(size) ?? 0]));
  const badge = draft.badge.trim();
  const stockQuantity = Object.values(stockPerSize).reduce((sum, count) => sum + count, 0);
  const category = draft.category.trim();
  const { id: _id, ...kept } = draft.source ?? ({} as Product);
  // `slug` stays as it was, so the product's page keeps its address when the name is edited.
  return {
    ...kept,
    name: draft.name.trim(),
    house: draft.brand.trim(),
    description: draft.description.trim(),
    category,
    categoriesList: [category],
    gender: draft.gender,
    price: formatPrice(price),
    originalPrice: formatPrice(oldPrice),
    discount: oldPrice > price ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0,
    image: draft.photos[0] ?? "",
    images: draft.photos,
    sizes,
    stockPerSize,
    stockQuantity,
    inStock: stockQuantity > 0,
    color: draft.color.trim(),
    material: draft.fabric.trim(),
    fabric: draft.fabric.trim(),
    type: draft.type.trim(),
    tag: badge,
    tags: badge ? [badge, ...(draft.source?.tags ?? []).filter((tag) => tag !== badge && tag !== draft.source?.tag)] : [],
    sku: draft.sku.trim() || newSku(),
    overviewTitle: draft.storyTitle.trim(),
    details: draft.story.trim(),
    productInfo: draft.details.trim(),
    seoTitle: draft.seoTitle.trim(),
    seoDescription: draft.seoDescription.trim(),
    seoKeywords: writeKeywords(draft),
    codEnabled: draft.codEnabled,
    showCardDiscount: draft.showCardDiscount,
    status: isLive ? "PUBLISHED" : "UNPUBLISHED",
    visibility: isLive ? "VISIBLE" : "HIDDEN",
  } as Omit<Product, "id">;
}

/** Leaves stock out when it was not edited, so units sold while the form was open are not put back. */
export function dropUneditedStock(draft: ProductDraft, product: Omit<Product, "id">): Partial<Product> {
  const before = draft.source ? JSON.stringify(toDraft(draft.source).sizes) : "";
  if (before !== JSON.stringify(draft.sizes)) return product;
  const stockFields = ["sizes", "stockPerSize", "stockQuantity", "inStock"];
  return Object.fromEntries(Object.entries(product).filter(([field]) => !stockFields.includes(field)));
}

const toCategoryKey = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/s$/, "");

/** Uses the spelling the shop already has, so "hoodie" does not become a second "Hoodies". */
export function matchCategory(typed: string, existing: readonly string[]): string {
  const name = typed.trim().replace(/\s+/g, " ");
  return existing.find((category) => toCategoryKey(category) === toCategoryKey(name)) ?? name;
}

/** Splits pasted text into web links, dropping ones already there. */
export function addPhotoLinks(photos: readonly string[], text: string): string[] {
  const links = text.split(/[\s,]+/).map((link) => link.trim()).filter(isWebLink);
  return [...new Set([...photos, ...links])];
}

export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length) return [...items];
  const rest = items.filter((_, index) => index !== from);
  return [...rest.slice(0, to), items[from], ...rest.slice(to)];
}

/** Every typed word has to appear somewhere in the product. */
export function matchesSearch(product: Product, text: string): boolean {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const content = [
    product.name, product.house, product.category, product.gender, product.type, product.color,
    product.material, product.fabric, product.sku, product.tag, parseMoney(product.price),
  ].join(" ").toLowerCase();
  // "men" is inside "women", so gender words must match a whole word.
  return words.every((word) => (["men", "women"].includes(word) ? content.split(/\s+/).includes(word) : content.includes(word)));
}
