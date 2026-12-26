import { getSizeStock, type SizeStock } from "./size-stock";

export interface StockProduct {
  id: string;
  name: string;
  image?: string;
  sku?: string;
  status?: string;
  visibility?: string;
  sizes?: string[];
  stockPerSize?: Record<string, number>;
}

export type StockLevel = "out" | "low" | "ok";
/** What the owner has typed but not saved: product id -> size -> text in the box. */
export type StockDrafts = Record<string, Record<string, string>>;

export const DEFAULT_LOW_STOCK = 5;
export const MAX_UNITS = 99_999;
const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];

const rank = (size: string) => {
  const index = SIZE_ORDER.indexOf(size.toUpperCase());
  return index === -1 ? SIZE_ORDER.length : index;
};

/** Letter sizes from small to large, then everything else (28, 30, "Free size") in natural order. */
export function sortSizes(sizes: string[]): string[] {
  return [...new Set(sizes)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "en", { numeric: true }));
}

/** Each size once, smallest first, including a size that has units but is missing from the size list. */
export function getStockRow(product: StockProduct): SizeStock[] {
  const sizes = sortSizes([...(product.sizes ?? []), ...Object.keys(product.stockPerSize ?? {})]);
  return getSizeStock({ sizes, stockPerSize: product.stockPerSize });
}

export const isOnSale = (product: StockProduct): boolean =>
  (product.status ?? "PUBLISHED").toUpperCase() === "PUBLISHED" && (product.visibility ?? "VISIBLE").toUpperCase() === "VISIBLE";

export function getStockLevel(product: StockProduct, lowLimit: number): StockLevel {
  const row = getStockRow(product);
  if (row.every(({ units }) => units === 0)) return "out";
  return row.some(({ units }) => units <= lowLimit) ? "low" : "ok";
}

/** Whole units from 0 up, or null when the box does not hold a usable number. */
export function parseUnits(text: string): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const units = Number(text);
  return units <= MAX_UNITS ? units : null;
}

/** Keeps the draft only while it differs from what is saved, so typing a number back undoes the change. */
export function editDraft(drafts: StockDrafts, product: StockProduct, size: string, text: string): StockDrafts {
  const saved = getStockRow(product).find((entry) => entry.size === size)?.units ?? 0;
  const { [size]: _previous, ...others } = drafts[product.id] ?? {};
  const row = parseUnits(text) === saved ? others : { ...others, [size]: text };
  const { [product.id]: _row, ...rest } = drafts;
  return Object.keys(row).length > 0 ? { ...rest, [product.id]: row } : rest;
}

/** Numbers to save for one product, or null while any box is invalid. */
export function readDraft(draft: Record<string, string>): Record<string, number> | null {
  const entries = Object.entries(draft).map(([size, text]) => [size, parseUnits(text)] as const);
  return entries.some(([, units]) => units === null) ? null : (Object.fromEntries(entries) as Record<string, number>);
}
