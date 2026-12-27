import type { Notif } from "./portal-state";

export type NotificationKind = "product" | "collection" | "sale" | "price_drop" | "coupon" | "info" | "order" | "review";

/** A row of `shop_notifications`. */
export interface ShopNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  link: string | null;
  image: string | null;
  item_id: string | null;
  /** Null when it is for every customer. */
  user_id: string | null;
  source: "admin" | "auto";
  created_at: string;
}

export interface NotificationState {
  readAt: number;
  dismissed: string[];
}

export interface FeedItem {
  id: string;
  title: string;
  body: string;
  link: string | null;
  image: string | null;
  at: number;
  isUnread: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const SHOWN_FOR_MS = 30 * DAY_MS;

/** Messages about orders and the wallet carry their time in different ways; the oldest ones only in their id. */
function getAccountMessageTime({ id, time, createdAt }: Notif): number {
  if (createdAt) return createdAt;
  const written = Date.parse(time);
  return Number.isNaN(written) ? Number(/^n-(\d{13})/.exec(id)?.[1]) || 0 : written;
}

/** One list, newest first, from the shop's messages and the customer's own order and wallet messages. */
export function buildFeed(rows: readonly ShopNotification[], account: readonly Notif[], state: NotificationState, now: number): FeedItem[] {
  const ownDrops = new Set(rows.filter(({ kind, item_id }) => kind === "price_drop" && item_id).map(({ item_id }) => item_id));
  const fromShop = rows
    // Someone told about a price drop in their bag does not need the message for everyone too.
    .filter(({ kind, item_id }) => kind !== "sale" || !item_id || !ownDrops.has(item_id))
    .map(({ id, title, body, link, image, created_at }) => ({ id, title, body, link, image, at: Date.parse(created_at) }));
  const fromAccount = [...new Map(account.map((message) => [message.id, message])).values()].map((message) => ({
    id: message.id,
    title: message.title,
    body: message.body,
    link: message.icon === "wallet" ? "/account?tab=coupons" : "/account?tab=orders",
    image: null,
    at: getAccountMessageTime(message),
  }));
  const dismissed = new Set(state.dismissed);
  return [...fromShop, ...fromAccount]
    .filter(({ id, at }) => !dismissed.has(id) && now - at < SHOWN_FOR_MS)
    .map((item) => ({ ...item, isUnread: item.at > state.readAt }))
    .sort((a, b) => b.at - a.at);
}

export function formatAge(at: number, now: number): string {
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`;
  const days = Math.floor(minutes / (24 * 60));
  return days === 1 ? "Yesterday" : `${days} days ago`;
}
