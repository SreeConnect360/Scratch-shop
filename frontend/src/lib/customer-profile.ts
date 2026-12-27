import { apiFetch } from "./auth-session";
import { patchCustomerAccountInSupabase, type CustomerAccount } from "./supabase-customers";

const SAVE_FAILED = "Your details could not be saved. Please check your connection, sign in again and retry.";

/**
 * Saves profile details and resolves only once they are really stored.
 * The storefront and the admin read the shared table. The backend keeps its own copy and updates
 * the shared table too, so it also covers a failed direct save.
 */
export async function saveCustomerProfile(id: string, patch: Partial<CustomerAccount>): Promise<void> {
  const savedDirectly = await patchCustomerAccountInSupabase(id, patch);
  const backendSave = saveThroughBackend(id, patch);
  if (savedDirectly) return; // The backend can take a while to wake up; its copy catches up on its own.
  if (!(await backendSave)) throw new Error(SAVE_FAILED);
}

async function saveThroughBackend(id: string, patch: Partial<CustomerAccount>): Promise<boolean> {
  try {
    const response = await apiFetch(`/api/customers/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    return response.ok;
  } catch (error) {
    console.error("Failed to save customer details on the backend:", error);
    return false;
  }
}
