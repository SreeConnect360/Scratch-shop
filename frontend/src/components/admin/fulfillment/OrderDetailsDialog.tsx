import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusChip } from "@/components/layout/AdminCommon";
import {
  cancelOrderAsStore, openOrderInvoice, openOrderLabel, refundCancelledOrder, syncOrder,
  type AdminOrder, type SavedRecord,
} from "@/lib/fulfillment";
import {
  SHIPROCKET_ORDERS_URL, describePayment, describeRefund, formatRupees, formatWhen, getRefundDue, getOrderStage, getStatusTone, getTrackingUrl,
} from "./fulfillment-view";
import { OwnCourierForm } from "./OwnCourierForm";
import { ActionButton, Detail, ItemLine, useAction } from "./shared";
import { TrackingUpdateForm } from "./TrackingUpdateForm";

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

const OWN_REASON = "Write my own reason";
const CANCEL_REASONS = ["Out of stock", "Address cannot be delivered to", "Customer asked to cancel", "Suspicious order", OWN_REASON] as const;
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
  const [ownReason, setOwnReason] = useState("");
  const [isEditingCourier, setIsEditingCourier] = useState(false);
  const { busy, run } = useAction();

  const stage = getOrderStage(order);
  const refundDue = getRefundDue(order);
  const history = readHistory(order.statusHistoryJson);
  const isOpen = stage !== "closed" && stage !== "delivered";
  const refund = describeRefund(order);
  const reason = cancelReason === OWN_REASON ? ownReason.trim() : cancelReason;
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

        {refund && (
          <p role="status" className={`rounded-lg border p-3 text-sm ${refund.isProblem ? "border-amber-500/40 bg-amber-500/10" : "border-border-subtle"}`}>{refund.text}</p>
        )}

        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label="Customer">{order.customerName}</Detail>
          <Detail label="Payment">{formatRupees(order.total)} · {describePayment(order)}{order.paymentDetail && <span className="block text-xs text-muted-foreground">{order.paymentDetail}</span>}</Detail>
          <Detail label="Delivery address">{order.address}</Detail>
          <Detail label="Shipping">
            {order.ownCourier && (
              <>
                {order.trackingUrl
                  ? <a href={order.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-4 hover:underline">{order.courierPartner} · {order.trackingNumber}</a>
                  : `${order.courierPartner} · ${order.trackingNumber}`}
                <span className="block text-xs text-muted-foreground">Booked by you, not in Shiprocket</span>
              </>
            )}
            {!order.shiprocketOrderId && !order.ownCourier && "Not sent yet"}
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
            <ActionButton variant="accent" isBusy={busy === "refund"} onClick={() => run("refund", () => refundCancelledOrder(order.id), save("The refund is on its way."))}>
              {order.refundStatus ? "Try the refund again" : `Refund ${formatRupees(refundDue)}`}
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
          {order.ownCourier && isOpen && !isEditingCourier && <ActionButton onClick={() => setIsEditingCourier(true)}>Change courier details</ActionButton>}
          {isOpen && !isCancelling && <ActionButton variant="danger" onClick={() => setIsCancelling(true)}>Cancel order</ActionButton>}
        </div>

        {isEditingCourier && (
          <div className="rounded-lg border border-border-subtle p-4">
            <OwnCourierForm order={order} onSaved={onSaved} onClose={() => setIsEditingCourier(false)} />
          </div>
        )}

        {isOpen && !order.shiprocketOrderId && stage !== "confirm" && (
          <section className="space-y-3 rounded-lg border border-border-subtle p-4">
            <h3 className="text-sm font-medium">Tell the customer where the parcel is</h3>
            <TrackingUpdateForm key={order.status} order={order} onSaved={onSaved} />
          </section>
        )}

        {isCancelling && isOpen && (
          <div className="space-y-3 rounded-lg border border-rose-500/30 p-4">
            <p className="text-sm">
              Cancelling puts the items back in stock, tells the customer the reason below, and sends the money back by itself: {(order.razorpayAmountPaid ?? 0) > 0 ? "to the account they paid with." : (order.walletAmountUsed ?? 0) > 0 ? "to their ReeVibes wallet at once." : "nothing was paid yet, so there is nothing to refund."}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Reason for cancelling" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} className={FIELD_CLASS}>
                {CANCEL_REASONS.map((reason) => <option key={reason}>{reason}</option>)}
              </select>
              {cancelReason === OWN_REASON && (
                <input autoFocus aria-label="Your reason, shown to the customer" placeholder="Your reason, shown to the customer" maxLength={300} value={ownReason} onChange={(event) => setOwnReason(event.target.value)} className={`${FIELD_CLASS} min-w-0 flex-1 basis-60`} />
              )}
              <ActionButton variant="danger" disabled={!reason} isBusy={busy === "cancel"} onClick={() => run("cancel", () => cancelOrderAsStore(order.id, reason), save(`${order.id} is cancelled.`)).then((isDone) => isDone && setIsCancelling(false))}>
                Cancel this order
              </ActionButton>
              <ActionButton variant="ghost" onClick={() => setIsCancelling(false)}>Keep it</ActionButton>
            </div>
          </div>
        )}

        <details className="border-t border-border-subtle pt-4 text-sm">
          <summary className="min-h-8 cursor-pointer text-muted-foreground hover:text-foreground">History{isOpen && order.shiprocketOrderId ? " and manual status" : ""}</summary>
          {isOpen && order.shiprocketOrderId && (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-muted-foreground">Shiprocket reports by itself. Use this only when it forgot an update.</p>
              <TrackingUpdateForm key={order.status} order={order} onSaved={onSaved} />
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
