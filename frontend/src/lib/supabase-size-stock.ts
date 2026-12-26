import { SUPABASE_URL, getHeaders } from "./supabase-catalog";

interface StockRecord {
  sizes_json: string | string[] | null;
  stock_per_size_json: string | null;
}

export interface SavedStock {
  sizes: string[];
  stockPerSize: Record<string, number>;
  stockQuantity: number;
  inStock: boolean;
}

const MAX_ATTEMPTS = 3;

function requestCatalogue(query: string, init: RequestInit): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/admin_product_catalog?${query}`, init).catch(() => {
    throw new Error("The database could not be reached. Check your connection and try again.");
  });
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value !== "string") return value as T;
  try {
    return (JSON.parse(value) as T) ?? fallback;
  } catch {
    return fallback;
  }
}

async function readRow(id: string): Promise<StockRecord> {
  const response = await requestCatalogue(`id=eq.${encodeURIComponent(id)}&select=sizes_json,stock_per_size_json`, { headers: getHeaders() });
  if (!response.ok) throw new Error("The current stock could not be read. Check your connection and try again.");
  const [row] = (await response.json()) as StockRecord[];
  if (!row) throw new Error("This product is no longer in the catalogue.");
  return row;
}

/**
 * Saves only the sizes that were changed. An order placed meanwhile changes the stored stock, so the
 * write is accepted only if the row is still as it was read; otherwise it is read and merged again.
 */
export async function saveSizeStock(id: string, changes: Record<string, number>, shownSizes: string[]): Promise<SavedStock> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const row = await readRow(id);
    const savedSizes = parseJson<string[]>(row.sizes_json, []);
    const sizes = savedSizes.length > 0 ? savedSizes : shownSizes;
    const empty = Object.fromEntries(sizes.map((size) => [size, 0]));
    const stockPerSize = { ...empty, ...parseJson<Record<string, number>>(row.stock_per_size_json, {}), ...changes };
    const stockQuantity = Object.values(stockPerSize).reduce((sum, units) => sum + (Number(units) || 0), 0);

    const unchanged = row.stock_per_size_json === null ? "is.null" : `eq.${encodeURIComponent(row.stock_per_size_json)}`;
    const response = await requestCatalogue(`id=eq.${encodeURIComponent(id)}&stock_per_size_json=${unchanged}&select=id`, {
      method: "PATCH",
      headers: getHeaders("return=representation"),
      body: JSON.stringify({
        sizes_json: JSON.stringify(sizes),
        stock_per_size_json: JSON.stringify(stockPerSize),
        stock_quantity: stockQuantity,
        in_stock: stockQuantity > 0,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!response.ok) throw new Error("The stock was not saved. Sign in again if needed, then retry.");
    if (((await response.json()) as unknown[]).length > 0) return { sizes, stockPerSize, stockQuantity, inStock: stockQuantity > 0 };
  }
  // The database also answers "nothing changed" when the admin session has ended.
  throw new Error("The stock was not saved. Sign in to the admin again, then retry.");
}
