import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusChip } from "@/components/layout/AdminCommon";
import {
  cancelOrderAsStore, openOrderInvoice, openOrderLabel, refundCancelledOrder, setOrderStatus, syncOrder,
  type AdminOrder, type SavedRecord,
} from "@/lib/fulfillment";
import {
  SHIPROCKET_ORDERS_URL, describePayment, formatRupees, formatWhen, getOnlineRefundDue, getOrderStage, getStatusTone, getTrackingUrl,
} from "./fulfillment-view";
import { ActionButton, Detail, ItemLine, useAction } from "./shared";

interface OrderDetailsDialogProps {
  order: AdminOrder;
  onClose: () => void;
  onConfirm: () => void;
  onSaved: (saved: SavedRecord) => void;
}

interface HistoryEntry {
  newStatus: string;
  timestamp: string;
  source?: string;
  comments?: string;
}

const MANUAL_STATUSES = ["Ready to Ship", "Shipped", "Out for Delivery", "Delivered", "Returned to Store"] as const;
const CANCEL_REASONS = ["Out of stock", "Address cannot be delivered to", "Customer asked to cancel", "Suspicious order"] as const;
const FIELD_CLASS = "min-h-10 rounded-lg border border-foreground/15 bg-surface px-3 text-sm text-foreground outline-none focus:border-accent";

function readHistory(json: string | undefined): HistoryEntry[] {
  try {
    const parsed: unknown = JSON.parse(json || "[]");
    return Array.isArray(parsed) ? [...(parsed as HistoryEntry[])].reverse() : [];
  } catch {
    return [];
  }
}

export function OrderDetailsDialog({ order, onClose, onConfirm, onSaved }: OrderDetailsDialogProps) {
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState<string>(CANCEL_REASONS[0]);
  const [manualStatus, setManualStatus] = useState<string>(MANUAL_STATUSES[0]);
  const { busy, run } = useAction();

  const stage = getOrderStage(order);
  const refundDue = getOnlineRefundDue(order);
  const history = readHistory(order.statusHistoryJson);
  const isOpen = stage !== "closed" && stage !== "delivered";
  const save = (message: string) => (saved: SavedRecord) => {
    onSaved(saved);
    return message;
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-3">
            {order.id} <StatusChip status={order.status} tone={getStatusTone(order.status)} />
          </DialogTitle>
          <DialogDescription>Placed {formatWhen(order.date)}</DialogDescription>
        </DialogHeader>

        {order.cancelReason && (
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm">
            Cancelled: {order.cancelReason}{order.cancelNote ? `. “${order.cancelNote}”` : ""}
          </p>
        )}

        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label="Customer">{order.customerName}</Detail>
          <Detail label="Payment">{formatRupees(order.total)} · {describePayment(order)}</Detail>
          <Detail label="Delivery address">{order.address}</Detail>
          <Detail label="Shipping">
            {!order.shiprocketOrderId && "Not in Shiprocket yet"}
            {order.shiprocketOrderId && !order.trackingNumber && `Shiprocket order ${order.shiprocketOrderId}. Waiting for you to choose a courier there.`}
            {order.trackingNumber && order.shiprocketOrderId && (
              <a href={getTrackingUrl(order.trackingNumber)} target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-4 hover:underline">
                {order.courierPartner ?? "Courier"} · {order.trackingNumber}
              </a>
            )}
            {order.estimatedDeliveryDate && order.shiprocketOrderId && <span className="block text-xs text-muted-foreground">Expected {order.estimatedDeliveryDate}</span>}
          </Detail>
        </dl>

        <section>
          <h3 className="text-sm font-medium">Items</h3>
          <ul className="divide-y divide-border-subtle">
            {order.items.map((item) => <ItemLine key={`${item.productId}-${item.selectedSize ?? ""}`} item={item} />)}
          </ul>
        </section>

        <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-4">
          {stage === "confirm" && <ActionButton variant="accent" onClick={onConfirm}>Confirm order</ActionButton>}
          {refundDue > 0 && (
            <ActionButton variant="accent" isBusy={busy === "refund"} onClick={() => run("refund", () => refundCancelledOrder(order.id), save("Razorpay is sending the refund."))}>
              Refund {formatRupees(refundDue)} online payment
            </ActionButton>
          )}
          {order.shiprocketOrderId && isOpen && (
            <>
              <a href={SHIPROCKET_ORDERS_URL} target="_blank" rel="noopener noreferrer" className="editorial-label inline-flex min-h-10 items-center gap-2 rounded-full border border-foreground/30 px-5 hover:border-foreground">
                Open Shiprocket <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <ActionButton isBusy={busy === "sync"} onClick={() => run("sync", () => syncOrder(order.id), save("Updated from Shiprocket."))}>Check for updates</ActionButton>
            </>
          )}
          {stage === "book" && order.trackingNumber && (
            <ActionButton isBusy={busy === "label"} onClick={() => run("label", () => openOrderLabel(order.id))}>Shipping label</ActionButton>
          )}
          <ActionButton isBusy={busy === "invoice"} onClick={() => run("invoice", () => openOrderInvoice(order.id))}>Print invoice</ActionButton>
          {isOpen && !isCancelling && <ActionButton variant="danger" onClick={() => setIsCancelling(true)}>Cancel order</ActionButton>}
        </div>

        {isCancelling && isOpen && (
          <div className="space-y-3 rounded-lg border border-rose-500/30 p-4">
            <p className="text-sm">
              Cancelling puts the items back in stock and returns any wallet money. {(order.razorpayAmountPaid ?? 0) > 0 && "You refund the online payment as a separate step afterwards."}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Reason for cancelling" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} className={FIELD_CLASS}>
                {CANCEL_REASONS.map((reason) => <option key={reason}>{reason}</option>)}
              </select>
              <ActionButton variant="danger" isBusy={busy === "cancel"} onClick={() => run("cancel", () => cancelOrderAsStore(order.id, cancelReason), save(`${order.id} is cancelled.`)).then((isDone) => isDone && setIsCancelling(false))}>
                Cancel this order
              </ActionButton>
              <ActionButton variant="ghost" onClick={() => setIsCancelling(false)}>Keep it</ActionButton>
            </div>
          </div>
        )}

        <details className="border-t border-border-subtle pt-4 text-sm">
          <summary className="min-h-8 cursor-pointer text-muted-foreground hover:text-foreground">History{isOpen ? " and manual status" : ""}</summary>
          {isOpen && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select aria-label="Set the status by hand" value={manualStatus} onChange={(event) => setManualStatus(event.target.value)} className={FIELD_CLASS}>
                {MANUAL_STATUSES.map((status) => <option key={status}>{status}</option>)}
              </select>
              <ActionButton isBusy={busy === "status"} onClick={() => run("status", () => setOrderStatus(order.id, manualStatus), save(`Status set to ${manualStatus}.`))}>Set status</ActionButton>
              <span className="text-xs text-muted-foreground">Only for parcels you send without Shiprocket.</span>
            </div>
          )}
          <ol className="mt-3 space-y-2">
            {history.length === 0 && <li className="text-muted-foreground">Nothing has changed since the order was placed.</li>}
            {history.map((entry) => (
              <li key={`${entry.timestamp}-${entry.newStatus}`}>
                <span className="font-medium">{entry.newStatus}</span>
                <span className="text-muted-foreground"> · {formatWhen(entry.timestamp)}{entry.comments ? ` · ${entry.comments}` : ""}</span>
              </li>
            ))}
          </ol>
        </details>
      </DialogContent>
    </Dialog>
  );
}
