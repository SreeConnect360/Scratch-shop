import * as Popover from "@radix-ui/react-popover";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Bell, X } from "@/components/icons";
import { useShopNotifications } from "@/hooks/use-shop-notifications";
import { getPushStatus, turnOffPush, turnOnPush, type PushStatus } from "@/lib/browser-push";
import { isInApp } from "@/lib/native-app";
import { confirmClearNotifications } from "@/lib/confirm";
import { formatAge, type FeedItem } from "@/lib/notification-feed";
import type { Notif } from "@/lib/portal-state";
import { cn } from "@/lib/utils";
import { ShopLink } from "./ShopLink";

const MAX_COUNT = 9;

interface NotificationBellProps {
  userId: string;
  /** Order and wallet messages stored with the account. */
  accountMessages: readonly Notif[];
}

/** Bell in the header with everything the shop told this customer. Only for signed-in customers. */
export function NotificationBell({ userId, accountMessages }: NotificationBellProps) {
  const { items, unreadCount, markRead, dismiss } = useShopNotifications(userId, accountMessages);
  const [isOpen, setIsOpen] = useState(false);

  const changeOpen = (open: boolean) => {
    setIsOpen(open);
    // Marked on closing, so new ones still stand out while the list is being read.
    if (!open && unreadCount > 0) markRead();
  };

  const clear = async () => {
    const ids = items.map(({ id }) => id);
    if (await confirmClearNotifications()) dismiss(ids);
  };

  return (
    <Popover.Root open={isOpen} onOpenChange={changeOpen}>
      <Popover.Trigger
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} new` : "Notifications"}
        className="icon-hover relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink-muted"
      >
        {/* A new message rings the bell once. */}
        <span key={unreadCount} className={cn("flex", unreadCount > 0 && "motion-ring")}><Bell size={22} /></span>
        {unreadCount > 0 && !isOpen && (
          <span aria-hidden="true" key={unreadCount} className="motion-pop absolute right-0 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 font-sans text-[10px] font-bold leading-none tabular-nums text-obsidian">
            {unreadCount > MAX_COUNT ? `${MAX_COUNT}+` : unreadCount}
          </span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="shop-portal-layout z-[140] flex max-h-[min(70svh,34rem)] w-[min(calc(100vw-1.5rem),24rem)] flex-col overflow-hidden rounded-3xl border border-border bg-background text-foreground motion-popover outline-none"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border py-3 pl-5 pr-3">
            <h2 className="font-serif text-lg">Notifications</h2>
            {items.length > 0 && (
              <button type="button" onClick={() => void clear()} className="min-h-10 cursor-pointer rounded-full px-3 text-xs font-semibold text-muted-foreground hover:text-foreground">
                Clear all
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">Nothing new. New pieces, price drops and order updates show up here.</p>
          ) : (
            <ul className="motion-stagger flex-1 divide-y divide-border overflow-y-auto overscroll-contain">
              {items.map((item) => (
                <NotificationRow key={item.id} item={item} onOpen={() => changeOpen(false)} onDismiss={() => dismiss([item.id])} />
              ))}
            </ul>
          )}
          <BrowserNotifications />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function NotificationRow({ item, onOpen, onDismiss }: { item: FeedItem; onOpen: () => void; onDismiss: () => void }) {
  const content = (
    <>
      {item.image ? (
        <img src={item.image} alt="" width={44} height={56} loading="lazy" className="h-14 w-11 shrink-0 rounded-lg object-cover" />
      ) : (
        <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gold/10 text-gold"><Bell size={18} /></span>
      )}
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm leading-snug", item.isUnread ? "font-semibold" : "text-foreground/85")}>
          {item.isUnread && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-gold align-middle"><span className="sr-only">New: </span></span>}
          {item.title}
        </span>
        {item.body && <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{item.body}</span>}
        <span className="mt-1 block text-xs text-muted-foreground/80">{formatAge(item.at, Date.now())}</span>
      </span>
    </>
  );
  return (
    <li className="flex items-start">
      {item.link ? (
        <ShopLink href={item.link} onClick={onOpen} className="flex min-w-0 flex-1 gap-3 py-3 pl-5 transition-colors hover:bg-foreground/5">{content}</ShopLink>
      ) : (
        <div className="flex min-w-0 flex-1 gap-3 py-3 pl-5">{content}</div>
      )}
      <button type="button" aria-label={`Remove: ${item.title}`} onClick={onDismiss} className="m-1 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
        <X size={15} />
      </button>
    </li>
  );
}

function BrowserNotifications() {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    getPushStatus()
      .then(setStatus)
      .catch((error) => console.warn("Browser notifications could not be checked:", error));
  }, []);

  const toggle = async () => {
    setIsBusy(true);
    try {
      setStatus(await (status === "on" ? turnOffPush() : turnOnPush()));
    } catch (error) {
      console.error("Browser notifications could not be changed:", error);
      toast.error("Notifications could not be turned on. Please try again in a minute.");
    } finally {
      setIsBusy(false);
    }
  };

  if (status === null || status === "unsupported") return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border bg-foreground/[0.03] px-5 py-3">
      <p className="text-xs leading-relaxed text-muted-foreground">
        {status === "blocked"
          ? "This browser blocks our notifications. Allow them in the site settings next to the address."
          : status === "on"
            ? isInApp() ? "You also get these when the app is closed." : "You also get these when the shop is closed."
            : isInApp() ? "Get these even when the app is closed." : "Get these even when the shop is closed."}
      </p>
      {status !== "blocked" && (
        <button type="button" disabled={isBusy} onClick={() => void toggle()} className="min-h-10 shrink-0 cursor-pointer rounded-full border border-gold/50 px-4 text-xs font-semibold text-foreground transition-colors hover:bg-gold/10 disabled:opacity-50">
          {status === "on" ? "Turn off" : isBusy ? "Turning on…" : "Turn on"}
        </button>
      )}
    </div>
  );
}
