import { apiGet, apiPost } from "./auth-session";
import type { NotificationDraft } from "./notification-draft";
import type { NotificationState, ShopNotification } from "./notification-feed";
import { getHeaders, SUPABASE_URL } from "./supabase-catalog";

const TABLE = `${SUPABASE_URL}/rest/v1/shop_notifications`;
const STATE = `${SUPABASE_URL}/rest/v1/notification_state`;
const FIELDS = "id,kind,title,body,link,image,item_id,user_id,source,created_at";
const SHOPPER_LIMIT = 40;
const ADMIN_LIMIT = 100;
const DISMISSED_KEPT = 200;

async function request<T>(url: string, init: RequestInit = {}, prefer?: string): Promise<T> {
  const response = await fetch(url, { ...init, headers: getHeaders(prefer) });
  if (!response.ok) throw new Error(`Notifications answered ${response.status}: ${await response.text()}`);
  return response.status === 204 ? (undefined as T) : response.json();
}

/** The database returns only what this customer may see. */
export async function fetchMyNotifications(userId: string): Promise<{ rows: ShopNotification[]; state: NotificationState }> {
  const [rows, states] = await Promise.all([
    request<ShopNotification[]>(`${TABLE}?select=${FIELDS}&or=(user_id.is.null,user_id.eq.${encodeURIComponent(userId)})&order=created_at.desc&limit=${SHOPPER_LIMIT}`),
    request<{ read_at: string; dismissed: string[] }[]>(`${STATE}?select=read_at,dismissed&user_id=eq.${encodeURIComponent(userId)}`),
  ]);
  const saved = states[0];
  return { rows, state: { readAt: saved ? Date.parse(saved.read_at) : 0, dismissed: saved?.dismissed ?? [] } };
}

export async function saveNotificationState(userId: string, { readAt, dismissed }: NotificationState): Promise<void> {
  const row = { user_id: userId, read_at: new Date(readAt).toISOString(), dismissed: dismissed.slice(-DISMISSED_KEPT) };
  await request(STATE, { method: "POST", body: JSON.stringify(row) }, "resolution=merge-duplicates,return=representation");
}

/** How far a message reached outside the shop. Null until the server has passed it on. */
export interface SentNotification extends ShopNotification {
  sent_browsers: number | null;
  sent_phones: number | null;
  send_failures: number | null;
}

/** Order updates and review reminders are personal and automatic, so they stay out of the admin list. */
export const fetchSentNotifications = (): Promise<SentNotification[]> =>
  request(`${TABLE}?select=${FIELDS},sent_browsers,sent_phones,send_failures&kind=not.in.(order,review)&order=created_at.desc&limit=${ADMIN_LIMIT}`);

/** Shown in the shop at once. The server then passes it on to browsers and phones. */
export async function sendNotification(draft: NotificationDraft): Promise<SentNotification> {
  const row = {
    kind: draft.kind,
    title: draft.title.trim(),
    body: draft.body.trim(),
    link: draft.link || null,
    image: draft.image.trim() || null,
    item_id: draft.kind === "product" ? draft.itemId || null : null,
    user_id: draft.userId || null,
    source: "admin",
  };
  const [saved] = await request<ShopNotification[]>(`${TABLE}?select=${FIELDS}`, { method: "POST", body: JSON.stringify(row) }, "return=representation");
  if (!saved) throw new Error("The notification was not sent. Sign in again and retry.");
  const waiting = { sent_browsers: null, sent_phones: null, send_failures: null };
  try {
    await apiPost("/api/push/send");
    const [passedOn] = await request<SentNotification[]>(`${TABLE}?select=sent_browsers,sent_phones,send_failures&id=eq.${saved.id}`);
    return { ...saved, ...waiting, ...passedOn };
  } catch (error) {
    // If the server is asleep it picks the message up by itself once it wakes.
    console.warn("Browsers and phones get this notification a little later:", error);
    return { ...saved, ...waiting };
  }
}

export async function deleteNotification(id: string): Promise<void> {
  const removed = await request<unknown[]>(`${TABLE}?id=eq.${encodeURIComponent(id)}&select=id`, { method: "DELETE" }, "return=representation");
  if (removed.length === 0) throw new Error("The notification was not removed. Reload the page and try again.");
}

/** Customers a message can reach outside the shop, and what stops it from reaching phones. */
export interface PushAudience {
  customers: number;
  phones: number;
  phoneProblem: string | null;
}

export const fetchPushAudience = (): Promise<PushAudience> => apiGet("/api/push/audience");
