import { fetchStoreContact, type StoreContact } from "./contact";
import type { Product } from "./data";
import { fetchBucketsFromSupabase, type Bucket } from "./supabase-buckets";
import { fetchAdminCatalogFromSupabase } from "./supabase-catalog";
import { fetchAllHomepageLayoutsFromSupabase } from "./supabase-homepage";

/** What every visitor sees, sent with the page so the first drawing is already the real shop. */
export interface Storefront {
  products: Product[];
  buckets: Bucket[];
  homepageLayout: Record<string, any> | null;
  contact: StoreContact | null;
}

const KEEP_MS = 30_000;
const PATIENCE_MS = 2_000;

let kept: { at: number; storefront: Storefront } | null = null;

async function fetchStorefront(): Promise<Storefront | null> {
  const [products, buckets, layouts, contact] = await Promise.all([
    fetchAdminCatalogFromSupabase(),
    fetchBucketsFromSupabase(),
    fetchAllHomepageLayoutsFromSupabase(),
    fetchStoreContact(),
  ]);
  if (!products) return null;
  const storefront = { products, buckets: buckets ?? [], homepageLayout: layouts.published, contact };
  kept = { at: Date.now(), storefront };
  return storefront;
}

/** Runs on the server. A slow database never holds the page back: the browser loads the shop itself then. */
export async function loadStorefront(): Promise<Storefront | null> {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.storefront;
  const tooSlow = new Promise<null>((resolve) => setTimeout(() => resolve(null), PATIENCE_MS));
  return (await Promise.race([fetchStorefront(), tooSlow])) ?? kept?.storefront ?? null;
}
