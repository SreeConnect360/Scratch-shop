import { getHeaders, requireRows, SUPABASE_URL } from "./supabase-catalog";

/** Where shoppers write to until the owner saves another address under Contact details. */
export const CONTACT_EMAIL = "reevibes05@gmail.com";

/** How shoppers reach the store. An empty phone or address is simply not shown. */
export interface StoreContact {
  email: string;
  phone: string;
  address: string;
}

export const DEFAULT_CONTACT: StoreContact = { email: CONTACT_EMAIL, phone: "", address: "" };

const TABLE = `${SUPABASE_URL}/rest/v1/shop_settings`;
const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export function readContact(saved: unknown): StoreContact {
  const fields = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>;
  return { email: text(fields.email) || CONTACT_EMAIL, phone: text(fields.phone), address: text(fields.address) };
}

/** Null when it could not be loaded, so what is already shown stays. */
export async function fetchStoreContact(): Promise<StoreContact | null> {
  try {
    const response = await fetch(`${TABLE}?id=eq.contact&select=value`, { headers: getHeaders() });
    if (!response.ok) return null;
    const rows: { value: unknown }[] = await response.json();
    return readContact(rows[0]?.value);
  } catch (error) {
    console.warn("The contact details could not be loaded:", error);
    return null;
  }
}

export async function saveStoreContact(contact: StoreContact): Promise<void> {
  const response = await fetch(TABLE, {
    method: "POST",
    headers: getHeaders("resolution=merge-duplicates,return=representation"),
    body: JSON.stringify({ id: "contact", value: readContact(contact), updated_at: new Date().toISOString() }),
  });
  if (!response.ok || !requireRows(await response.json()).ok) {
    throw new Error("The contact details were not saved. Sign in again and retry.");
  }
}

/** What stops these details from being saved, or null. */
export function contactProblem({ email, phone }: StoreContact): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return "Enter an email address customers can write to.";
  if (phone.trim() && phone.replace(/\D/g, "").length < 8) return "Enter the whole phone number, or leave it empty to hide it.";
  return null;
}

export const phoneLink = (phone: string): string => `tel:${phone.replace(/[^+\d]/g, "")}`;
