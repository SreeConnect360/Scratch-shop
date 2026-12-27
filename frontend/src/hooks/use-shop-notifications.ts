import { useCallback, useEffect, useMemo, useState } from "react";
import { resumePush } from "@/lib/browser-push";
import { buildFeed, type NotificationState, type ShopNotification } from "@/lib/notification-feed";
import type { Notif } from "@/lib/portal-state";
import { fetchMyNotifications, saveNotificationState } from "@/lib/shop-notifications";

const CHECK_EVERY_MS = 60_000;
const NOTHING_SEEN: NotificationState = { readAt: 0, dismissed: [] };

/** The signed-in customer's notifications, kept fresh while the page is in view. */
export function useShopNotifications(userId: string, accountMessages: readonly Notif[]) {
  const [rows, setRows] = useState<ShopNotification[]>([]);
  const [state, setState] = useState<NotificationState | null>(null);

  useEffect(() => {
    let isCurrent = true;
    const load = () => {
      if (document.hidden) return;
      fetchMyNotifications(userId)
        .then((found) => {
          if (!isCurrent) return;
          setRows(found.rows);
          // A reply that left before the last click must not undo it.
          setState((known) => ({
            readAt: Math.max(known?.readAt ?? 0, found.state.readAt),
            dismissed: [...new Set([...found.state.dismissed, ...(known?.dismissed ?? [])])],
          }));
        })
        .catch((error) => console.warn("Notifications could not be loaded:", error));
    };
    const onWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === "shop-notification") load();
    };
    load();
    resumePush().catch((error) => console.warn("Browser notifications could not be resumed:", error));
    const timer = setInterval(load, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", load);
    navigator.serviceWorker?.addEventListener("message", onWorkerMessage);
    return () => {
      isCurrent = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
      navigator.serviceWorker?.removeEventListener("message", onWorkerMessage);
    };
  }, [userId]);

  const items = useMemo(
    () => (state ? buildFeed(rows, accountMessages, state, Date.now()) : []),
    [rows, accountMessages, state],
  );

  const change = useCallback(
    (next: NotificationState) => {
      setState(next);
      saveNotificationState(userId, next).catch((error) => console.warn("Notifications could not be updated:", error));
    },
    [userId],
  );
  const known = state ?? NOTHING_SEEN;

  return {
    items,
    unreadCount: items.filter(({ isUnread }) => isUnread).length,
    markRead: () => change({ ...known, readAt: Date.now() }),
    dismiss: (ids: string[]) => change({ ...known, dismissed: [...known.dismissed, ...ids] }),
  };
}
