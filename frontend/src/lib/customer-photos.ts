import { apiFetch } from "./auth-session";
import { BACKEND_URL } from "./config";

/** Loads a customer's photo with the viewer's session. The caller frees the returned address. */
export async function fetchPhotoUrl(address: string): Promise<string> {
  const response = await apiFetch(address.slice(BACKEND_URL.length));
  if (!response.ok) throw new Error(`The photo was refused (${response.status}).`);
  return URL.createObjectURL(await response.blob());
}
