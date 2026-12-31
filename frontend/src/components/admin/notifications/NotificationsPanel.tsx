import { useCallback, useEffect, useState } from "react";
import { AdminCard, StatusChip } from "@/components/layout/AdminCommon";
import type { Product } from "@/lib/data";
import { formatAge, type NotificationKind } from "@/lib/notification-feed";
import type { usePortal } from "@/lib/portal-state";
import { deleteNotification, fetchPushAudience, fetchSentNotifications, sendNotification, type PushAudience, type SentNotification } from "@/lib/shop-notifications";
import { ConfirmDialog } from "../ConfirmDialog";
import { ActionButton, useAction } from "../fulfillment/shared";
import { NotificationComposer } from "./NotificationComposer";

type PortalState = ReturnType<typeof usePortal>["state"];

const KIND_LABELS: Record<NotificationKind, string> = {
  product: "Product", collection: "Collection", sale: "Discount", price_drop: "Price drop in bag", coupon: "Coupon", info: "Information",
  order: "Order", review: "Review",
};

interface NotificationsPanelProps {
  products: Product[];
  coupons: PortalState["coupons"];
  buckets: PortalState["buckets"];
  customers: PortalState["users"];
}

export function NotificationsPanel({ products, coupons, buckets, customers }: NotificationsPanelProps) {
  const [sent, setSent] = useState<SentNotification[] | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [reach, setReach] = useState<PushAudience | null>(null);
  const [removing, setRemoving] = useState<SentNotification | null>(null);
  const { busy, run } = useAction();

  const load = useCallback(() => {
    setHasFailed(false);
    fetchSentNotifications().then(setSent).catch((error) => {
      console.error("Sent notifications could not be loaded:", error);
      setHasFailed(true);
    });
  }, []);

  useEffect(() => {
    load();
    fetchPushAudience().then(setReach).catch((error) => console.warn("The browser audience is unknown:", error));
  }, [load]);

  const nameOf = (id: string) => {
    const customer = customers.find((entry) => entry.id === id);
    return customer ? `${customer.firstName} ${customer.lastName}`.trim() || customer.email : "One customer";
  };

  return (
    <div className="space-y-6">
      <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
        New products, new collections and discounts are announced to every signed-in customer automatically, and a customer hears when a piece in their bag gets cheaper.
      </p>
      {reach && (
        <dl className="grid max-w-xl grid-cols-2 gap-6 border-y border-border-subtle py-4">
          <Reach label="In a browser" count={reach.customers} />
          <Reach label="On a phone with the app" count={reach.phones} />
        </dl>
      )}
      {reach?.phoneProblem && (
        <p role="status" className="max-w-prose rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm leading-relaxed">
          Phones get no notifications right now. {reach.phoneProblem} Copy the whole key file from Firebase (Project settings, Service accounts, Generate new private key) into that setting on Render, then save.
        </p>
      )}

      <NotificationComposer
        products={products}
        coupons={coupons}
        buckets={buckets}
        customers={customers}
        isSending={busy === "send"}
        onSend={(draft) => run("send", () => sendNotification(draft), (saved) => {
          setSent((list) => [saved, ...(list ?? [])]);
          return "Notification sent.";
        })}
      />

      <section aria-labelledby="sent-title" className="space-y-3">
        <h2 id="sent-title" className="font-serif text-xl">Sent</h2>
        <AdminCard className="overflow-hidden p-0!">
          {hasFailed && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-muted-foreground">
              The list could not be loaded. <ActionButton onClick={load}>Try again</ActionButton>
            </div>
          )}
          {!hasFailed && sent === null && <p className="px-4 py-12 text-center text-sm text-muted-foreground">Loading…</p>}
          {sent?.length === 0 && <p className="px-4 py-12 text-center text-sm text-muted-foreground">Nothing sent yet.</p>}
          <ul className="divide-y divide-border-subtle">
            {sent?.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">{entry.title} <StatusChip status={KIND_LABELS[entry.kind]} /></p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{entry.body}</p>
                </div>
                <p className="text-sm text-muted-foreground sm:text-right">
                  {entry.user_id ? nameOf(entry.user_id) : "All customers"} · {entry.source === "auto" ? "automatic" : "by you"} · {formatAge(Date.parse(entry.created_at), Date.now())}
                  {entry.sent_browsers !== null && <span className="block text-xs">Delivered to {count(entry.sent_browsers, "browser")} and {count(entry.sent_phones ?? 0, "phone")}{entry.send_failures ? `, ${entry.send_failures} failed` : ""}</span>}
                </p>
                <ActionButton variant="ghost" onClick={() => setRemoving(entry)}>Remove<span className="sr-only"> {entry.title}</span></ActionButton>
              </li>
            ))}
          </ul>
        </AdminCard>
      </section>

      {removing && (
        <ConfirmDialog
          title="Remove this notification?"
          description={`“${removing.title}” disappears from customers' lists. This cannot be undone, and browsers that already showed it keep it.`}
          confirmLabel="Remove"
          isBusy={busy === "remove"}
          onConfirm={() => void run("remove", () => deleteNotification(removing.id), () => {
            setSent((list) => list?.filter(({ id }) => id !== removing.id) ?? null);
            return "Notification removed.";
          }).finally(() => setRemoving(null))}
          onCancel={() => setRemoving(null)}
        />
      )}
    </div>
  );
}

const count = (total: number, noun: string) => `${total} ${noun}${total === 1 ? "" : "s"}`;

function Reach({ label, count: total }: { label: string; count: number }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-serif text-2xl tabular-nums">{total} {total === 1 ? "customer" : "customers"}</dd>
    </div>
  );
}
