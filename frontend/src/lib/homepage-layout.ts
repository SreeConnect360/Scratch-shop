import { DEFAULT_HOMEPAGE_LAYOUT } from "./portal-state";

/** The layout is free-form JSON edited by admins, so sections are read defensively. */
export type HomepageLayout = Record<string, any> & { sectionOrder: string[] };

const EDITABLE_SECTIONS = [
  "announcement", "hero", "categories", "trending", "newArrivals", "campaign", "collections", "showroom",
  "bestSellers", "limitedStock", "influencerPicks", "reviews", "recentlyViewed", "brandStory", "footer", "chatbot",
] as const;

/** Sections older layouts still list but the shop no longer shows. */
const RETIRED_SECTIONS = ["recommended", "flashSale", "lookbook", "newsletter", "navigation", "liveFeed", "newArrival"];

/** Shown by the page frame rather than inside the page, so their place in the list means nothing. */
const FIXED_SECTIONS = ["announcement", "footer", "chatbot"];

/** Fills gaps in a saved layout with defaults, so the editor and the shop read the same shape. */
export function normalizeHomepageLayout(saved: Record<string, any>): HomepageLayout {
  const defaults: Record<string, any> = DEFAULT_HOMEPAGE_LAYOUT;
  const sections = Object.fromEntries(
    EDITABLE_SECTIONS.map((id) => [id, { ...defaults[id], ...(saved[id] ?? {}) }]),
  );
  const savedOrder: string[] = Array.isArray(saved.sectionOrder) ? saved.sectionOrder : defaults.sectionOrder;
  const known = savedOrder.filter((id) => !RETIRED_SECTIONS.includes(id));
  const missing = EDITABLE_SECTIONS.filter((id) => !known.includes(id));
  return { ...defaults, ...saved, ...sections, sectionOrder: missing.reduce<string[]>(insertSection, known) };
}

/** The rail starts right after the collection it belongs to; anything else goes last. */
function insertSection(order: string[], id: string): string[] {
  const spot = id === "showroom" ? order.indexOf("collections") : -1;
  return spot === -1 ? [...order, id] : [...order.slice(0, spot + 1), id, ...order.slice(spot + 1)];
}

export function getMovableSections(order: readonly string[]): string[] {
  return order.filter((id) => !FIXED_SECTIONS.includes(id) && !RETIRED_SECTIONS.includes(id));
}

/** Announcement first, page sections in shop order, then the footer and chatbot. */
export function getEditorSections(order: readonly string[]): string[] {
  return ["announcement", ...getMovableSections(order), "footer", "chatbot"];
}

/** Swaps a section with its visible neighbour; the order is unchanged at either end. */
export function moveSection(order: readonly string[], id: string, step: -1 | 1): string[] {
  const movable = getMovableSections(order);
  const neighbour = movable[movable.indexOf(id) + step];
  if (!movable.includes(id) || !neighbour) return [...order];
  return order.map((entry) => (entry === id ? neighbour : entry === neighbour ? id : entry));
}

/** Shown until the admin types a heading of their own. */
const DEFAULT_TITLES: Record<string, string> = {
  categories: "Shop by category",
  trending: "Trending now",
  newArrivals: "New arrivals",
  /** The cover shows the name of its bucket. */
  collections: "",
  bestSellers: "Best sellers",
  limitedStock: "Almost gone",
  influencerPicks: "Stylist picks",
  reviews: "What customers say",
  recentlyViewed: "Recently viewed",
};

export function getSectionTitle(layout: Record<string, any>, id: string): string {
  return String(layout[id]?.title || "").trim() || DEFAULT_TITLES[id] || "";
}

export const hasEditableTitle = (id: string): boolean => id in DEFAULT_TITLES;
export const getDefaultTitle = (id: string): string => DEFAULT_TITLES[id] ?? "";

export const isAddedSection = (id: string): boolean => /^(section|subbanner|banner|bucket)-/.test(id);
export const isBanner = (id: string): boolean => /^(sub)?banner-/.test(id);

const SECTION_NAMES: Record<string, string> = {
  announcement: "Message bar at the top",
  hero: "Main banner",
  categories: "Categories",
  trending: "Trending",
  newArrivals: "New arrivals",
  campaign: "Campaign",
  collections: "Collection with cover",
  showroom: "Collections rail (3D)",
  bestSellers: "Best sellers",
  limitedStock: "Almost sold out",
  influencerPicks: "Hand-picked",
  reviews: "Customer reviews",
  recentlyViewed: "Recently viewed",
  brandStory: "Our story",
  footer: "Footer",
  chatbot: "Shopping assistant",
};

/** What the admin calls a section in the editor. */
export function getSectionName(layout: Record<string, any>, id: string): string {
  if (SECTION_NAMES[id]) return SECTION_NAMES[id];
  const name = String(layout[id]?.name || layout[id]?.title || "").trim();
  return `${isBanner(id) ? "Banner" : "Product line"}${name ? `: ${name}` : ""}`;
}

/** Adds an empty banner or product line above the story and footer, where it can be moved from. */
export function addSection(layout: HomepageLayout, kind: "banner" | "products"): { layout: HomepageLayout; id: string } {
  const id = `${kind === "banner" ? "subbanner" : "section"}-${Date.now()}`;
  const section = kind === "banner"
    ? { id, name: "", enabled: true, banners: [{ id: "slide-1" }] }
    : { id, name: "", subname: "", enabled: true, bucketIds: [], productIds: [] };
  return { id, layout: { ...layout, [id]: section, sectionOrder: [...layout.sectionOrder, id] } };
}

export function removeSection(layout: HomepageLayout, id: string): HomepageLayout {
  const { [id]: _removed, ...rest } = layout;
  return { ...rest, sectionOrder: layout.sectionOrder.filter((entry) => entry !== id) };
}
