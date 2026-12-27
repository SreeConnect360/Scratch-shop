import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminCard, StatusChip } from "@/components/layout/AdminCommon";
import type { AdminOrder } from "@/lib/fulfillment";
import { describePaymentMessage } from "@/lib/payment-messages";
import { getPaymentTotals, hasActiveDowntime } from "@/lib/payment-totals";
import { fetchRazorpayWebhookEvents, type RazorpayWebhookEvent } from "@/lib/supabase-razorpay-webhooks";
import { describePayment, formatRupees, formatWhen, getOnlineRefundDue, isCashOnDelivery, summarizeItems } from "../fulfillment/fulfillment-view";
import { ActionButton, SearchBox, StageTabs, useAction } from "../fulfillment/shared";

const RAZORPAY_WEBHOOK_URL = "https://scratch-render-sj9n.onrender.com/api/webhooks/razorpay";

const VIEWS = [
  { id: "all", label: "All orders" },
  { id: "online", label: "Paid online" },
  { id: "wallet", label: "Used wallet" },
  { id: "cash", label: "Cash on delivery" },
  { id: "due", label: "Refund owed" },
  { id: "messages", label: "Razorpay messages" },
] as const;
type View = (typeof VIEWS)[number]["id"];

const EMPTY_TEXT: Record<View, string> = {
  all: "No orders yet.",
  online: "No online payments yet.",
  wallet: "Nobody has paid from their wallet yet.",
  cash: "No cash on delivery orders.",
  due: "You owe no refunds.",
  messages: "Razorpay has not sent any messages yet.",
};

interface PaymentsPanelProps {
  orders: AdminOrder[];
  onOpenOrder: (orderId: string) => void;
  onOpenCustomer: (customerId: string) => void;
}

const count = (total: number, noun: string) => `${total} ${noun}${total === 1 ? "" : "s"}`;
const usedWallet = (order: AdminOrder) => (order.walletAmountUsed ?? 0) > 0 || /wallet/i.test(order.paymentMethod ?? "");
const paidOnline = (order: AdminOrder) => (order.razorpayAmountPaid ?? 0) > 0 || Boolean(order.razorpayPaymentId);
const includes = (query: string, texts: (string | undefined)[]) => texts.some((text) => text?.toLowerCase().includes(query));

function Figure({ label, amount, note }: { label: string; amount: number; note: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-serif text-2xl tabular-nums text-foreground sm:text-3xl">{formatRupees(amount)}</dd>
      <dd className="mt-1 text-xs text-muted-foreground">{note}</dd>
    </div>
  );
}

function OrderPayment({ order, onOpenOrder, onOpenCustomer }: { order: AdminOrder } & Omit<PaymentsPanelProps, "orders">) {
  const due = getOnlineRefundDue(order);
  return (
    <li className="grid items-center gap-x-6 gap-y-2 py-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)_auto]">
      <div className="min-w-0">
        <button type="button" onClick={() => onOpenCustomer(order.userId)} className="max-w-full cursor-pointer truncate text-sm font-medium text-foreground underline-offset-4 hover:text-accent hover:underline">
          {order.customerName}
        </button>
        <p className="mt-1 truncate text-xs text-muted-foreground">{summarizeItems(order)} · {formatWhen(order.date)}</p>
      </div>
      <div className="min-w-0 text-xs text-muted-foreground">
        <p>{describePayment(order)}</p>
        {order.razorpayPaymentId && <p className="mt-1 select-all break-all font-mono">{order.razorpayPaymentId}</p>}
        {due > 0 && <p className="mt-1 text-amber-600 dark:text-amber-400">{formatRupees(due)} to refund</p>}
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm tabular-nums">{formatRupees(order.total)}</span>
        <ActionButton variant={due > 0 ? "accent" : "outline"} onClick={() => onOpenOrder(order.id)}>{due > 0 ? "Refund" : "Open order"}</ActionButton>
      </div>
    </li>
  );
}

function PaymentMessage({ event }: { event: RazorpayWebhookEvent }) {
  const { label, tone } = describePaymentMessage(event);
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-2 py-4">
      <div className="min-w-0 flex-1 basis-60">
        <p className="flex flex-wrap items-center gap-2 text-sm"><StatusChip status={label} tone={tone} /> {event.customer_email}</p>
        {event.error_description && <p className="mt-1.5 text-xs text-rose-500">{event.error_description}</p>}
        <p className="mt-1.5 break-all text-xs text-muted-foreground">{formatWhen(event.created_at)}{event.entity_id && ` · ${event.entity_id}`}</p>
      </div>
      {Boolean(event.amount) && <span className="text-sm tabular-nums">{formatRupees(event.amount)}</span>}
    </li>
  );
}

export function PaymentsPanel({ orders, onOpenOrder, onOpenCustomer }: PaymentsPanelProps) {
  const [events, setEvents] = useState<RazorpayWebhookEvent[]>([]);
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");
  const { busy, run } = useAction();

  const load = useCallback(async () => setEvents(await fetchRazorpayWebhookEvents()), []);
  useEffect(() => void load(), [load]);

  const totals = useMemo(() => getPaymentTotals(events), [events]);
  const byView = useMemo(() => {
    const newestFirst = [...orders].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return {
      all: newestFirst,
      online: newestFirst.filter(paidOnline),
      wallet: newestFirst.filter(usedWallet),
      cash: newestFirst.filter(isCashOnDelivery),
      due: newestFirst.filter((order) => getOnlineRefundDue(order) > 0),
    };
  }, [orders]);
  const counts: Record<View, number> = {
    all: byView.all.length, online: byView.online.length, wallet: byView.wallet.length,
    cash: byView.cash.length, due: byView.due.length, messages: events.length,
  };

  const query = search.trim().toLowerCase();
  const messages = view === "messages"
    ? events.filter((event) => includes(query, [describePaymentMessage(event).label, event.customer_email, event.entity_id, event.id]))
    : [];
  const shown = view === "messages"
    ? []
    : byView[view].filter((order) => includes(query, [order.id, order.customerName, order.razorpayPaymentId, ...order.items.map(({ name }) => name)]));

  const copyAddress = () =>
    run("copy", () => navigator.clipboard.writeText(RAZORPAY_WEBHOOK_URL), () => "Copied. Paste it in Razorpay under Settings, Webhooks.");

  return (
    <AdminCard className="space-y-5 max-sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-muted-foreground">Money in, refunds and payouts, as reported by Razorpay.</p>
        <ActionButton isBusy={busy === "refresh"} onClick={() => void run("refresh", load, () => "Payments are up to date.")}>Refresh</ActionButton>
      </div>

      {hasActiveDowntime(events) && (
        <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          Razorpay reports a problem at one of its banks, so some payments may fail. Shoppers can still pay another way.
        </p>
      )}

      <dl className="grid grid-cols-2 gap-6 border-y border-border-subtle py-5 lg:grid-cols-4">
        <Figure label="Received" amount={totals.captured.amount} note={count(totals.captured.count, "online payment")} />
        <Figure label="Refunded" amount={totals.refunded.amount} note={`${count(totals.refunded.count, "refund")} sent`} />
        <Figure label="Paid to your bank" amount={totals.settlements.amount} note={count(totals.settlements.count, "payout")} />
        <Figure label="In dispute" amount={totals.disputes.amount} note={totals.disputes.count > 0 ? "Answer in Razorpay" : "Nothing to answer"} />
      </dl>

      <SearchBox label="Search customer, order or payment ID" value={search} onChange={setSearch} />
      <StageTabs label="Payments" stages={VIEWS} counts={counts} active={view} onSelect={setView} />

      {view === "messages" && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <p>Everything Razorpay told the shop, newest first.</p>
          <ActionButton variant="ghost" isBusy={busy === "copy"} onClick={() => void copyAddress()}>Copy webhook address</ActionButton>
        </div>
      )}

      {shown.length + messages.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">{query ? "Nothing matches that search." : EMPTY_TEXT[view]}</p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {shown.map((order) => <OrderPayment key={order.id} order={order} onOpenOrder={onOpenOrder} onOpenCustomer={onOpenCustomer} />)}
          {messages.map((event) => <PaymentMessage key={event.id} event={event} />)}
        </ul>
      )}
    </AdminCard>
  );
}
