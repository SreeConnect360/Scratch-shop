import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AttentionPanel } from "@/components/admin/AttentionPanel";
import { formatRupees } from "@/components/admin/fulfillment/fulfillment-view";
import { StageTabs, useAction, ActionButton } from "@/components/admin/fulfillment/shared";
import { AdminCard } from "@/components/layout/AdminCommon";
import type { AttentionItem } from "@/lib/admin-attention";
import { computeOverviewMetrics, type TimeframeFilter } from "@/lib/supabase-overview";

const PERIODS = [
  { id: "today", label: "Today" },
  { id: "7days", label: "7 days" },
  { id: "30days", label: "30 days" },
  { id: "all_time", label: "All time" },
] as const satisfies readonly { id: TimeframeFilter; label: string }[];

interface OverviewPanelProps {
  attention: AttentionItem[];
  orders: any[];
  returns: any[];
  customers: any[];
  products: any[];
  onRefresh: () => Promise<void>;
}

function Figure({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="py-4 sm:px-6 sm:first:pl-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd key={value} className="motion-appear mt-1 font-serif text-3xl tabular-nums tracking-tight text-foreground">{value}</dd>
      {note && <dd className="mt-1 text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}

export function OverviewPanel({ attention, orders, returns, customers, products, onRefresh }: OverviewPanelProps) {
  const [period, setPeriod] = useState<TimeframeFilter>("30days");
  const { busy, run } = useAction();
  const byPeriod = useMemo(
    () => Object.fromEntries(PERIODS.map(({ id }) => [id, computeOverviewMetrics(id, orders, returns, customers, products)])) as Record<TimeframeFilter, ReturnType<typeof computeOverviewMetrics>>,
    [orders, returns, customers, products],
  );
  const metrics = byPeriod[period];
  const counts = Object.fromEntries(PERIODS.map(({ id }) => [id, byPeriod[id].totalOrdersCount])) as Record<TimeframeFilter, number>;
  const stages = [
    { label: "To accept", count: metrics.pendingApprovalCount },
    { label: "On the way", count: metrics.inShippingCount },
    { label: "Delivered", count: metrics.deliveredOrdersCount },
    { label: "Cancelled", count: metrics.declinedOrdersCount },
    { label: "Returns", count: metrics.totalReturnsCount },
  ];
  const payments = [
    { label: "Paid online", amount: metrics.razorpayPaymentsAmount },
    { label: "Paid from wallet", amount: metrics.walletPaymentsAmount },
    { label: "Cash on delivery", amount: metrics.codPaymentsAmount },
  ];
  const paid = payments.reduce((sum, { amount }) => sum + amount, 0);

  return (
    <div className="space-y-6">
      <AttentionPanel items={attention} />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <StageTabs label="Period, with the number of orders" stages={PERIODS} counts={counts} active={period} onSelect={setPeriod} />
        <ActionButton isBusy={busy !== null} onClick={() => void run("refresh", onRefresh, () => "Up to date.")}>Refresh</ActionButton>
      </div>

      <AdminCard className="py-2!">
        <dl className="grid divide-y divide-border-subtle sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          <Figure label="Sales after refunds" value={formatRupees(metrics.netRevenueAmount)} note={`${formatRupees(metrics.turnoverAmount)} before refunds`} />
          <Figure label="Orders" value={metrics.totalOrdersCount} />
          <Figure label="New customers" value={metrics.newUsersCount} />
          <Figure label="Refunds to pay" value={formatRupees(metrics.pendingRefundAmount)} note={`${formatRupees(metrics.settledRefundAmount)} already refunded`} />
        </dl>
      </AdminCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <AdminCard>
          <h2 className="font-serif text-lg text-foreground">Orders by stage</h2>
          <ul className="mt-3 divide-y divide-border-subtle">
            {stages.map(({ label, count }) => (
              <li key={label} className="flex justify-between py-2.5 text-sm"><span className="text-muted-foreground">{label}</span><span className="tabular-nums text-foreground">{count}</span></li>
            ))}
          </ul>
        </AdminCard>
        <AdminCard>
          <h2 className="font-serif text-lg text-foreground">How shoppers paid</h2>
          <ul className="mt-4 space-y-5">
            {payments.map(({ label, amount }) => {
              const share = paid > 0 ? Math.round((amount / paid) * 100) : 0;
              return (
                <li key={label}>
                  <div className="flex justify-between text-sm"><span className="text-muted-foreground">{label}</span><span className="tabular-nums text-foreground">{formatRupees(amount)} · {share}%</span></div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/10"><div key={`${period}-${share}`} className="motion-fill h-full rounded-full bg-accent" style={{ width: `${share}%` }} /></div>
                </li>
              );
            })}
          </ul>
        </AdminCard>
      </div>

      <AdminCard>
        <h2 className="font-serif text-lg text-foreground">Top sellers</h2>
        {metrics.topProducts.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Nothing sold in this period.</p>}
        <ol className="mt-2 divide-y divide-border-subtle">
          {metrics.topProducts.map((product, index) => (
            <li key={product.id || index} className="flex items-center gap-4 py-3">
              <span className="w-5 text-sm tabular-nums text-muted-foreground">{index + 1}</span>
              {product.image ? <img src={product.image} alt="" width={40} height={52} loading="lazy" className="h-13 w-10 shrink-0 rounded object-cover" /> : <span className="h-13 w-10 shrink-0 rounded bg-surface-3" />}
              <span className="min-w-0 flex-1 truncate text-sm text-foreground">{product.name}</span>
              <span className="text-right text-sm tabular-nums text-foreground">{product.unitsSold} sold<span className="block text-xs text-muted-foreground">{formatRupees(product.revenue)}</span></span>
              <Link to="/admin" search={{ tab: "stock" } as any} className={`hidden w-24 text-right text-sm tabular-nums hover:text-accent sm:block ${product.stockLeft > 0 ? "text-muted-foreground" : "text-rose-500"}`}>
                {product.stockLeft > 0 ? `${product.stockLeft} left` : "No stock"}
              </Link>
            </li>
          ))}
        </ol>
      </AdminCard>
    </div>
  );
}
