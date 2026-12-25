import { DEFAULT_HOMEPAGE_LAYOUT } from "./portal-state";

/** The layout is free-form JSON edited by admins, so sections are read defensively. */
export type HomepageLayout = Record<string, any> & { sectionOrder: string[] };

const EDITABLE_SECTIONS = [
  "announcement", "hero", "categories", "trending", "newArrivals", "campaign", "collections",
  "bestSellers", "limitedStock", "influencerPicks", "reviews", "recentlyViewed", "brandStory", "chatbot",
] as const;

/** Sections older layouts still list but the shop no longer shows. */
const RETIRED_SECTIONS = ["recommended", "flashSale", "lookbook", "newsletter", "navigation", "footer", "liveFeed", "newArrival"];

/** Shown by the page frame rather than inside the page, so their place in the list means nothing. */
const FIXED_SECTIONS = ["announcement", "chatbot"];

/** Fills gaps in a saved layout with defaults, so the editor and the shop read the same shape. */
export function normalizeHomepageLayout(saved: Record<string, any>): HomepageLayout {
  const defaults: Record<string, any> = DEFAULT_HOMEPAGE_LAYOUT;
  const sections = Object.fromEntries(
    EDITABLE_SECTIONS.map((id) => [id, { ...defaults[id], ...(saved[id] ?? {}) }]),
  );
  const savedOrder: string[] = Array.isArray(saved.sectionOrder) ? saved.sectionOrder : defaults.sectionOrder;
  const known = savedOrder.filter((id) => !RETIRED_SECTIONS.includes(id));
  const missing = EDITABLE_SECTIONS.filter((id) => !known.includes(id));
  return { ...defaults, ...saved, ...sections, sectionOrder: [...known, ...missing] };
}

export function getMovableSections(order: readonly string[]): string[] {
  return order.filter((id) => !FIXED_SECTIONS.includes(id) && !RETIRED_SECTIONS.includes(id));
}

/** Announcement first, page sections in shop order, chatbot last. */
export function getEditorSections(order: readonly string[]): string[] {
  return ["announcement", ...getMovableSections(order), "chatbot"];
}

/** Swaps a section with its visible neighbour; the order is unchanged at either end. */
export function moveSection(order: readonly string[], id: string, step: -1 | 1): string[] {
  const movable = getMovableSections(order);
  const neighbour = movable[movable.indexOf(id) + step];
  if (!movable.includes(id) || !neighbour) return [...order];
  return order.map((entry) => (entry === id ? neighbour : entry === neighbour ? id : entry));
}
