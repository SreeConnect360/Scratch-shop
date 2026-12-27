import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./supabase-catalog";
import { apiFetch, supabaseSessionHeader } from "./auth-session";
/**
 * Supabase Razorpay Webhooks Client & Helper Service
 * Loads the Razorpay webhook action events.
 */


export interface RazorpayWebhookEvent {
  id: string;
  event_id?: string;
  event_type: string;
  entity_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  customer_email?: string;
  customer_contact?: string;
  error_code?: string;
  error_description?: string;
  payload_json?: any;
  signature_valid?: boolean;
  created_at: string;
}

/**
 * Fetches webhook events from Supabase with fallback to backend REST endpoint
 */
export async function fetchRazorpayWebhookEvents(): Promise<RazorpayWebhookEvent[]> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/razorpay_webhook_events?select=*&order=created_at.desc&limit=150`, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        ...supabaseSessionHeader(),
      },
    });
    if (res.ok) {
      const data = await res.json();
      return (data || []).map((row: any) => ({
        ...row,
        amount: Number(row.amount || 0),
        payload_json: typeof row.payload_json === "string" ? JSON.parse(row.payload_json) : row.payload_json,
      }));
    }
  } catch (err) {
    console.warn("Could not fetch webhook events from Supabase, attempting backend fallback:", err);
  }

  // Fallback to backend REST endpoint
  try {
    const backendRes = await apiFetch("/api/webhooks/razorpay/events");
    if (backendRes.ok) {
      const data = await backendRes.json();
      return (data || []).map((row: any) => ({
        ...row,
        amount: Number(row.amount || 0),
      }));
    }
  } catch (err) {
    console.error("Failed to fetch webhook events from backend fallback:", err);
  }

  return [];
}
