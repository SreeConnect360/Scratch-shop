import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { AdminCard, StatusChip } from "@/components/layout/AdminCommon";
import type { AdminOrder, SavedRecord } from "@/lib/fulfillment";
import { ConfirmOrderDialog } from "./ConfirmOrderDialog";
import { OrderDetailsDialog } from "./OrderDetailsDialog";
import {
  ORDER_STAGES, describePayment, describeSizes, formatRupees, formatWhen, getRefundDue, getOrderStage, getStatusTone, summarizeItems,
  type OrderStage,
} from "./fulfillment-view";
import { ActionButton, SearchBox, StageTabs } from "./shared";

interface OrdersPanelProps {
  orders: AdminOrder[];
  /** Opened right away, for links from other sections. */
  initialOrderId?: string | null;
  /** Stage named in the address, when a link asks for one. */
  initialStage?: string;
  onSaved: (saved: SavedRecord) => void;
}

function matches(order: AdminOrder, query: string): boolean {
  const text = [order.id, order.customerName, order.address, order.trackingNumber, order.shiprocketOrderId, ...order.items.map((item) => item.name)];
  return text.some((value) => value?.toLowerCase().includes(query));
}

function exportOrders(orders: AdminOrder[], stage: string): void {
  const rows = orders.map((order) => ({
    Order: order.id, Placed: formatWhen(order.date), Customer: order.customerName, Address: order.address,
    Items: order.items.map((item) => `${item.name} (${describeSizes(item)})`).join("; "), Total: order.total,
    Payment: describePayment(order), Status: order.status, Courier: order.courierPartner ?? "", Tracking: order.trackingNumber ?? "",
  }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), "Orders");
  XLSX.writeFile(book, `reevibes-orders-${stage}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function OrdersPanel({ orders, initialOrderId = null, initialStage, onSaved }: OrdersPanelProps) {
  const [stage, setStage] = useState<OrderStage>(ORDER_STAGES.find(({ id }) => id === initialStage)?.id ?? "confirm");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(initialOrderId);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const byStage = useMemo(() => {
    const groups: Record<OrderStage, AdminOrder[]> = { confirm: [], book: [], moving: [], delivered: [], closed: [] };
    [...orders]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .forEach((order) => groups[getOrderStage(order)].push(order));
    return groups;
  }, [orders]);

  const query = search.trim().toLowerCase();
  // A search looks through every stage, because the stage is often what the owner is trying to find out.
  const visible = query ? orders.filter((order) => matches(order, query)) : byStage[stage];
  const current = ORDER_STAGES.find((item) => item.id === stage) ?? ORDER_STAGES[0];
  const counts = Object.fromEntries(ORDER_STAGES.map(({ id }) => [id, byStage[id].length])) as Record<OrderStage, number>;
  const openOrder = orders.find((order) => order.id === openId);
  const confirmingOrder = orders.find((order) => order.id === confirmId);

  const confirm = (id: string) => {
    setOpenId(null);
    setConfirmId(id);
  };

  return (
    <AdminCard className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-2xl">Orders</h2>
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <SearchBox label="Search order, customer or tracking number" value={search} onChange={setSearch} />
          <ActionButton onClick={() => exportOrders(visible, query ? "search" : stage)} disabled={visible.length === 0}>Export to Excel</ActionButton>
        </div>
      </div>

      <StageTabs label="Order stages" stages={ORDER_STAGES} counts={counts} active={stage} onSelect={(id) => { setStage(id); setSearch(""); }} />
      <p className="text-sm text-muted-foreground">{query ? `${visible.length} found in all stages` : current.hint}</p>

      {visible.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">{query ? "No order matches that search." : current.empty}</p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {visible.map((order) => <OrderRow key={order.id} order={order} onOpen={() => setOpenId(order.id)} onConfirm={() => confirm(order.id)} />)}
        </ul>
      )}

      {openOrder && <OrderDetailsDialog key={openOrder.id} order={openOrder} onClose={() => setOpenId(null)} onConfirm={() => confirm(openOrder.id)} onSaved={onSaved} />}
      {confirmingOrder && <ConfirmOrderDialog key={confirmingOrder.id} order={confirmingOrder} onClose={() => setConfirmId(null)} onSaved={onSaved} />}
    </AdminCard>
  );
}

interface OrderRowProps {
  order: AdminOrder;
  onOpen: () => void;
  onConfirm: () => void;
}

function OrderRow({ order, onOpen, onConfirm }: OrderRowProps) {
  const refundDue = getRefundDue(order);
  const isWaiting = getOrderStage(order) === "confirm";
  return (
    <li className="grid items-center gap-x-6 gap-y-3 py-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_auto]">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">{order.customerName} · {summarizeItems(order)}</p>
        <p className="mt-1 text-xs text-muted-foreground"><span className="font-mono">{order.id}</span> · {formatWhen(order.date)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-sm tabular-nums">{formatRupees(order.total)}</span>
        <StatusChip status={order.status} tone={getStatusTone(order.status)} />
        <span className="w-full text-xs text-muted-foreground">
          {refundDue > 0 ? `${formatRupees(refundDue)} still to refund` : order.trackingNumber && (order.shiprocketOrderId || order.ownCourier) ? `${order.courierPartner ?? "Courier"} · ${order.trackingNumber}` : describePayment(order)}
        </span>
      </div>
      <div className="flex gap-2 sm:justify-end">
        <ActionButton variant="ghost" onClick={onOpen}>Details</ActionButton>
        {isWaiting && <ActionButton variant="accent" onClick={onConfirm}>Confirm</ActionButton>}
      </div>
    </li>
  );
}
