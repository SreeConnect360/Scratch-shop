import { z } from "zod";
import { apiGet } from "./auth-session";

/** Product ids, most sold first. */
export async function fetchBestSellers(): Promise<string[]> {
  return z.array(z.string()).parse(await apiGet<unknown>("/api/products/best-sellers"));
}
