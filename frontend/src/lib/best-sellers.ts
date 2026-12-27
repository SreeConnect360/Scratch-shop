import { apiGet } from "./auth-session";

/** Product ids, most sold first. */
export async function fetchBestSellers(): Promise<string[]> {
  const ids = await apiGet<unknown>("/api/products/best-sellers");
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) throw new Error("The best-seller list has an unexpected shape.");
  return ids;
}
