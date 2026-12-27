import type { Product } from "./data";
import { toShopPath } from "./shop-links";
import { findCollection } from "./slug";
import { getSizeStock } from "./size-stock";

export interface Scheduled {
  scheduleStart?: string;
  scheduleEnd?: string;
  expiryDate?: string;
  expiryTime?: string;
}

/** A slide shows from its start until the end of its last day (or the exact time, when one is set). */
export function isWithinSchedule(slide: Scheduled, now: number = Date.now()): boolean {
  const start = slide.scheduleStart ? new Date(slide.scheduleStart).getTime() : NaN;
  if (!Number.isNaN(start) && now < start) return false;
  const lastDay = slide.scheduleEnd || slide.expiryDate;
  if (!lastDay) return true;
  const hasTime = lastDay.includes("T");
  const end = new Date(hasTime ? lastDay : `${lastDay}T${slide.expiryTime ? `${slide.expiryTime}:00` : "23:59:59"}`).getTime();
  return Number.isNaN(end) || now <= end;
}

/** A banner someone has only started has nothing to show yet. */
export const hasPicture = (slide: { desktopImage?: string; mobileImage?: string; videoUrl?: string }): boolean =>
  Boolean(slide.desktopImage?.trim() || slide.mobileImage?.trim() || slide.videoUrl?.trim());

export interface DemandCounts {
  productViews: Record<string, number>;
  productCartAdditions: Record<string, number>;
  productPurchases: Record<string, number>;
}

const sortByScore = (products: readonly Product[], getScore: (id: string) => number): Product[] =>
  [...products].sort((a, b) => getScore(b.id) - getScore(a.id));

/** Views, bag additions and purchases together, purchases counting most. */
const getDemand = (id: string, counts: DemandCounts): number =>
  (counts.productViews[id] ?? 0) +
  (counts.productCartAdditions[id] ?? 0) * 3 +
  (counts.productPurchases[id] ?? 0) * 5;

/**
 * Most wanted first. Pieces nobody has looked at yet only fill the end of the list, and there
 * `shownElsewhere` goes last so the page does not repeat another line for no reason.
 */
export function rankByDemand(
  products: readonly Product[],
  counts: DemandCounts,
  shownElsewhere: readonly Product[] = [],
): Product[] {
  const wanted = products.filter((product) => getDemand(product.id, counts) > 0);
  const rest = products.filter((product) => !wanted.includes(product));
  return [
    ...sortByScore(wanted, (id) => getDemand(id, counts)),
    ...rest.filter((product) => !shownElsewhere.includes(product)),
    ...rest.filter((product) => shownElsewhere.includes(product)),
  ];
}

/** Units sold first; bag additions only separate pieces that sold equally. */
export const rankBySales = (products: readonly Product[], counts: DemandCounts): Product[] =>
  sortByScore(
    products,
    (id) => (counts.productPurchases[id] ?? 0) * 1000 + Math.min(counts.productCartAdditions[id] ?? 0, 999),
  );

/** Products in the order an admin listed them; ones that were deleted or hidden drop out. */
export function pickProducts(products: readonly Product[], ids: readonly string[] | undefined): Product[] {
  return (ids ?? []).flatMap((id) => products.find((product) => product.id === id) ?? []);
}

export const getUnitsLeft = (product: Product): number =>
  getSizeStock(product).reduce((sum, { units }) => sum + units, 0);

export interface CategoryCount {
  name: string;
  count: number;
}

/** Product categories with something in them, biggest first. */
export function countCategories(products: readonly Product[]): CategoryCount[] {
  const names = products.map((product) => (product.category || "").trim()).filter(Boolean);
  return [...new Set(names)]
    .map((name) => ({ name, count: names.filter((other) => other === name).length }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** The collection an admin-entered link opens, if it opens one. */
export function getLinkedCollection<T extends { id: string; name?: string; hidden?: boolean }>(
  href: string | undefined,
  collections: T[] | undefined,
): T | undefined {
  const url = new URL(toShopPath(href), "https://shop.invalid");
  const fromPath = url.pathname.match(/^\/collections\/([^/]+)/)?.[1];
  const found = findCollection(collections, url.searchParams.get("bucketId") ?? (fromPath && decodeURIComponent(fromPath)) ?? undefined);
  return found?.hidden ? undefined : found;
}
