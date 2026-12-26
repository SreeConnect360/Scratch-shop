import { defaultParseSearch, defaultStringifySearch } from "@tanstack/react-router";
import { slugify } from "./slug";

/**
 * Pages read their filters from search params (`/categories?view=collections`). Visitors see
 * plain paths instead (`/collections`). The router runs every address through this pair, so
 * links keep using search params, and old addresses redirect to the clean ones.
 */

type Search = Record<string, unknown>;

interface InternalAddress {
  pathname: string;
  search: Search;
}

const TAG_BY_PATH: Record<string, string> = {
  "new-arrivals": "New",
  trending: "Trending",
  bestsellers: "Bestsellers",
};
const PATH_BY_TAG: Record<string, string> = {
  New: "new-arrivals",
  "New Arrivals": "new-arrivals",
  Trending: "trending",
  Bestsellers: "bestsellers",
};
const GENDER_BY_PATH: Record<string, string> = { women: "Women", men: "Men", unisex: "Unisex" };
const SEARCH_SEGMENT = "search";
const MULTI_SIZE = /^Multi-Size \((.+)\)$/;

/** The section shown when a page is opened without naming one; it needs no path of its own. */
const DEFAULT_TAB: Record<string, string> = {
  account: "profile",
  orders: "history",
  admin: "overview",
};

const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** "red shirt" -> "red-shirt". Real hyphens become underscores so the text survives the trip. */
const termToSegment = (term: string) => term.replace(/-/g, "_").replace(/ /g, "-");
const segmentToTerm = (segment: string) => segment.replace(/-/g, " ").replace(/_/g, "-");
/** A path made only of dots would be read as "this folder" or "parent folder". */
const isPathSafe = (term: string) => !/^\.*$/.test(term.trim());

/** "Multi-Size (S: 2, M: 1)" -> "multi-Sx2-Mx1" */
function sizeToSegment(size: string): string {
  const multi = size.match(MULTI_SIZE);
  if (!multi) return size;
  const parts = multi[1].split(", ").map((part) => part.replace(": ", "x"));
  return ["multi", ...parts].join("-");
}
function segmentToSize(segment: string): string {
  if (!segment.startsWith("multi-")) return segment;
  const parts = segment.split("-").slice(1);
  return `Multi-Size (${parts.map((part) => part.replace(/x(\d+)$/, ": $1")).join(", ")})`;
}

export const searchPagePath = (term: string) =>
  `/${SEARCH_SEGMENT}/${encodeURIComponent(termToSegment(term.trim()))}`;

function categoriesToPath(search: Search): { segments: string[]; rest: Search } {
  const { view, bucketId, tag, brand, gender, category, q, ...rest } = search;
  const segments: string[] = [];
  const kept: Search = { ...rest };

  if (isText(bucketId)) segments.push("collections", bucketId);
  else if (view === "collections") segments.push("collections");
  else if (isText(tag) && PATH_BY_TAG[tag]) segments.push(PATH_BY_TAG[tag]);
  else if (isText(brand) && slugify(brand)) segments.push("brands", slugify(brand));
  else segments.push("categories");

  if (isText(tag) && segments[0] !== PATH_BY_TAG[tag]) kept.tag = tag;
  if (isText(brand) && segments[0] !== "brands") kept.brand = brand;

  if (isText(gender) && GENDER_BY_PATH[gender.toLowerCase()]) segments.push(gender.toLowerCase());

  if (isText(category) && category !== "All") {
    const slug = slugify(category);
    const isAmbiguous = !slug || slug === SEARCH_SEGMENT || slug in GENDER_BY_PATH;
    if (isAmbiguous) kept.category = category;
    else segments.push(slug);
  }

  if (isText(q)) {
    if (isPathSafe(q)) segments.push(SEARCH_SEGMENT, termToSegment(q));
    else kept.q = q;
  }
  return { segments, rest: kept };
}

function pathToCategories([first, ...others]: string[]): Search | null {
  const search: Search = {};
  let remaining = others;
  if (first === "collections") {
    if (others[0]) search.bucketId = others[0];
    else search.view = "collections";
    remaining = others.slice(1);
  } else if (first === "brands" && others[0]) {
    search.brand = others[0];
    remaining = others.slice(1);
  } else if (TAG_BY_PATH[first]) {
    search.tag = TAG_BY_PATH[first];
  } else if (first !== "categories") {
    return null;
  }

  if (GENDER_BY_PATH[remaining[0]]) {
    search.gender = GENDER_BY_PATH[remaining[0]];
    remaining = remaining.slice(1);
  }
  if (remaining[0] && remaining[0] !== SEARCH_SEGMENT) {
    search.category = remaining[0];
    remaining = remaining.slice(1);
  }
  if (remaining[0] === SEARCH_SEGMENT && remaining[1]) {
    search.q = segmentToTerm(remaining[1]);
    remaining = remaining.slice(2);
  }
  // Anything left over is not one of our addresses, so let it reach the "not found" page.
  return remaining.length === 0 ? search : null;
}

/** Visitor's address -> the page and search params it stands for. */
export function toInternalAddress(pathname: string, search: Search): InternalAddress {
  const segments = pathname.split("/").filter(Boolean).map(decodeSegment);
  const [first, second, third, fourth] = segments;
  const unchanged = { pathname, search };

  if (first === "checkout" && segments.length <= 4) {
    return {
      pathname: "/cart",
      search: {
        ...search,
        buyNow: "true",
        ...(second && { productId: second }),
        ...(third && { size: segmentToSize(third) }),
        ...(fourth && { coupon: fourth }),
      },
    };
  }
  if (first === SEARCH_SEGMENT && second && segments.length === 2) {
    return { pathname: "/search", search: { ...search, q: segmentToTerm(second) } };
  }
  if (first in DEFAULT_TAB && second && segments.length === 2) {
    return { pathname: `/${first}`, search: { ...search, tab: second } };
  }
  const filters = first ? pathToCategories(segments) : null;
  return filters ? { pathname: "/categories", search: { ...search, ...filters } } : unchanged;
}

/** Page and search params -> the address visitors see. */
export function toPublicAddress(pathname: string, search: Search): InternalAddress {
  const segments = pathname.split("/").filter(Boolean);
  const unchanged = { pathname, search };
  if (segments.length !== 1) return unchanged;
  const [page] = segments;
  const build = (parts: string[], rest: Search) => ({
    pathname: `/${parts.map(encodeURIComponent).join("/")}`,
    search: rest,
  });

  if (page === "categories") {
    const { segments: parts, rest } = categoriesToPath(search);
    return build(parts, rest);
  }
  if (page === "cart" && search.buyNow === "true") {
    const { buyNow: _buyNow, productId, size, coupon, ...rest } = search;
    if (!isText(productId) || !isText(size)) return build(["checkout"], rest);
    return build(
      ["checkout", productId, sizeToSegment(size), ...(isText(coupon) ? [coupon] : [])],
      rest,
    );
  }
  if (page === SEARCH_SEGMENT && isText(search.q) && isPathSafe(search.q)) {
    const { q, ...rest } = search;
    return build([SEARCH_SEGMENT, termToSegment(q as string)], rest);
  }
  if (page in DEFAULT_TAB && isText(search.tab)) {
    const { tab, ...rest } = search;
    return build(tab === DEFAULT_TAB[page] ? [page] : [page, tab as string], rest);
  }
  return unchanged;
}

function rewriteWith(convert: typeof toInternalAddress) {
  return ({ url }: { url: URL }) => {
    const search = defaultParseSearch(url.search);
    const next = convert(url.pathname, search);
    if (next.search === search) return url;
    const rewritten = new URL(url.href);
    rewritten.pathname = next.pathname;
    rewritten.search = defaultStringifySearch(next.search);
    return rewritten;
  };
}

export const cleanUrlRewrite = {
  input: rewriteWith(toInternalAddress),
  output: rewriteWith(toPublicAddress),
};
