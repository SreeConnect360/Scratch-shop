import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusChip } from "@/components/layout/AdminCommon";
import type { ReturnRequest } from "@/lib/portal-state";
import { approveReturn, markReturnReceived, refundReturn, rejectReturn, syncReturn, type AdminOrder, type SavedRecord } from "@/lib/fulfillment";
import { describePayment, formatRupees, formatWhen, getReturnStage, getStatusTone, getTrackingUrl, isPickupMissing } from "./fulfillment-view";
import { ActionButton, Detail, useAction } from "./shared";

interface ReturnDetailsDialogProps {
  request: ReturnRequest;
  order: AdminOrder | undefined;
  onClose: () => void;
  onSaved: (saved: SavedRecord) => void;
}

const REJECTION_REASONS = [
  "The return window has ended", "The item was used or damaged", "Original tags are missing",
  "Original packaging is missing", "The photos do not show the problem", "This product cannot be returned",
] as const;
const OTHER = "Other";
const FIELD_CLASS = "min-h-10 rounded-lg border border-foreground/15 bg-surface px-3 text-sm text-foreground outline-none focus:border-accent";

export function ReturnDetailsDialog({ request, order, onClose, onSaved }: ReturnDetailsDialogProps) {
  const [isRejecting, setIsRejecting] = useState(false);
  const [reason, setReason] = useState<string>(REJECTION_REASONS[0]);
  const [otherReason, setOtherReason] = useState("");
  const [refundMode, setRefundMode] = useState<"ORIGINAL" | "WALLET">("ORIGINAL");
  const { busy, run } = useAction();

  const stage = getReturnStage(request);
  const paidOnline = (order?.razorpayAmountPaid ?? 0) > 0 && Boolean(order?.razorpayPaymentId);
  const save = (message: string) => (saved: SavedRecord) => {
    onSaved(saved);
    return message;
  };
  const approve = (pickup: boolean) =>
    run(pickup ? "pickup" : "approve", () => approveReturn(request.id, pickup),
      save(pickup ? "Approved. Book the pickup in Shiprocket under Return Orders." : "Approved without a pickup."));

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-3">
            {request.productName} <StatusChip status={request.status} tone={getStatusTone(request.status)} />
          </DialogTitle>
          <DialogDescription>{request.id} · asked {formatWhen(request.createdAt)}</DialogDescription>
        </DialogHeader>

        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label="Customer">{request.customerName}</Detail>
          <Detail label="Order">{request.orderId}{order && ` · ${describePayment(order)}`}</Detail>
          <Detail label="Item">Size {request.selectedSize ?? "—"} · quantity {request.qty ?? 1}</Detail>
          <Detail label="Refund">{formatRupees(request.refundAmount)}</Detail>
          <Detail label="Reason">{request.reason}{request.comment && <span className="block text-muted-foreground">“{request.comment}”</span>}</Detail>
          <Detail label="Pickup">
            {request.returnAwb && request.shiprocketReturnOrderId
              ? <a href={getTrackingUrl(request.returnAwb)} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">{request.returnCourier ?? "Courier"} · {request.returnAwb}</a>
              : request.shiprocketReturnOrderId ? `Shiprocket return ${request.shiprocketReturnOrderId}. Waiting for you to book the pickup there.` : "Not in Shiprocket"}
          </Detail>
          {order && <Detail label="Pickup address">{order.address}</Detail>}
          {request.rejectionReason && <Detail label="Refused because">{request.rejectionReason}</Detail>}
          {request.refundTransactionId && stage === "done" && (
            <Detail label="Refund sent">{request.refundMethod} · {request.refundDate}<span className="block font-mono text-xs text-muted-foreground">{request.refundTransactionId}</span></Detail>
          )}
        </dl>

        {(request.images.length > 0 || request.videos.length > 0) && (
          <section>
            <h3 className="mb-2 text-sm font-medium">Photos and videos from the customer</h3>
            <div className="flex flex-wrap gap-2">
              {request.images.map((url, index) => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                  <img src={url} alt={`Customer photo ${index + 1}`} width={96} height={96} loading="lazy" className="h-24 w-24 rounded-lg object-cover" />
                </a>
              ))}
              {request.videos.map((url) => <video key={url} src={url} controls preload="metadata" className="h-24 rounded-lg" />)}
            </div>
          </section>
        )}

        {stage === "refund" && paidOnline && (
          <fieldset className="space-y-2 border-t border-border-subtle pt-4 text-sm">
            <legend className="sr-only">Where the refund goes</legend>
            <label className="flex min-h-8 cursor-pointer items-center gap-2">
              <input type="radio" name="refund-mode" checked={refundMode === "ORIGINAL"} onChange={() => setRefundMode("ORIGINAL")} /> The way the customer paid
            </label>
            <label className="flex min-h-8 cursor-pointer items-center gap-2">
              <input type="radio" name="refund-mode" checked={refundMode === "WALLET"} onChange={() => setRefundMode("WALLET")} /> All to the ReeVibes wallet
            </label>
          </fieldset>
        )}
        {stage === "refund" && !paidOnline && <p className="text-sm text-muted-foreground">This order was not paid online, so the refund goes to the customer's ReeVibes wallet.</p>}

        <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-4">
          {(stage === "review" || isPickupMissing(request)) && (
            <ActionButton variant="accent" isBusy={busy === "pickup"} onClick={() => approve(true)}>
              {stage === "review" ? "Approve and send to Shiprocket" : "Send pickup to Shiprocket"}
            </ActionButton>
          )}
          {stage === "review" && <ActionButton isBusy={busy === "approve"} onClick={() => approve(false)}>Approve without pickup</ActionButton>}
          {stage === "collect" && (
            <>
              <ActionButton variant={isPickupMissing(request) ? "outline" : "accent"} isBusy={busy === "receive"} onClick={() => run("receive", () => markReturnReceived(request.id), save("Marked as received. You can refund it now."))}>
                Item received
              </ActionButton>
              {request.shiprocketReturnOrderId && (
                <ActionButton isBusy={busy === "sync"} onClick={() => run("sync", () => syncReturn(request.id), save("Updated from Shiprocket."))}>Check for updates</ActionButton>
              )}
            </>
          )}
          {stage === "refund" && (
            <ActionButton variant="accent" isBusy={busy === "refund"} onClick={() => run("refund", () => refundReturn(request.id, refundMode), save(`${formatRupees(request.refundAmount)} refunded.`))}>
              Refund {formatRupees(request.refundAmount)}
            </ActionButton>
          )}
          {stage !== "done" && request.status !== "Refund Failed" && !isRejecting && <ActionButton variant="danger" onClick={() => setIsRejecting(true)}>Refuse return</ActionButton>}
        </div>

        {isRejecting && stage !== "done" && (
          <div className="space-y-3 rounded-lg border border-rose-500/30 p-4">
            <p className="text-sm">The customer sees this reason.</p>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Reason for refusing" value={reason} onChange={(event) => setReason(event.target.value)} className={FIELD_CLASS}>
                {[...REJECTION_REASONS, OTHER].map((option) => <option key={option}>{option}</option>)}
              </select>
              {reason === OTHER && <input aria-label="Your reason" value={otherReason} onChange={(event) => setOtherReason(event.target.value)} className={`${FIELD_CLASS} flex-1`} />}
              <ActionButton
                variant="danger"
                isBusy={busy === "reject"}
                disabled={reason === OTHER && !otherReason.trim()}
                onClick={() => run("reject", () => rejectReturn(request.id, reason === OTHER ? otherReason : reason), save("The return is refused."))}
              >
                Refuse this return
              </ActionButton>
              <ActionButton variant="ghost" onClick={() => setIsRejecting(false)}>Go back</ActionButton>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
