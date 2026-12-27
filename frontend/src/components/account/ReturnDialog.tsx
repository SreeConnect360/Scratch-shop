import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "@/components/icons";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatMoney, refundFor, requestReturn, sizesOf, type MyOrder, type OrderLine } from "@/lib/my-orders";
import { PhotoPicker } from "./PhotoPicker";
import { DIALOG, FIELD, PRIMARY } from "./styles";

const REASONS = ["It doesn't fit", "I received the wrong piece", "It is faulty or poorly made", "It arrived damaged", "It looks different from the photos", "Something is missing", "I changed my mind"];
const PHOTO_REASONS = new Set(REASONS.slice(1, 6));

interface ReturnDialogProps {
  order: MyOrder;
  line: OrderLine;
  maxUnits: number;
  onClose: () => void;
  onRequested: () => void;
}

/** Where the money goes back to. The store decides the way it was paid. */
function refundWay({ razorpayAmountPaid, walletAmountUsed }: MyOrder): { method: string; text: string } {
  if (razorpayAmountPaid > 0 && walletAmountUsed > 0) return { method: "Original Payment Method", text: "back to your wallet and the account you paid with, in the same shares" };
  if (razorpayAmountPaid > 0) return { method: "Original Payment Method", text: "to the account you paid with, usually 5 to 7 working days after we receive the piece" };
  return { method: "ReeVibes Wallet", text: "to your ReeVibes wallet once we receive the piece" };
}

export function ReturnDialog({ order, line, maxUnits, onClose, onRequested }: ReturnDialogProps) {
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [units, setUnits] = useState(1);
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const refund = refundWay(order);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reason) {
      setProblem("Choose why you are returning it.");
      return;
    }
    setIsSending(true);
    try {
      await requestReturn({
        orderId: order.id,
        productId: line.productId,
        productName: line.name,
        selectedSize: Object.keys(line.sizeBreakdown ?? {}).length > 1 ? undefined : sizesOf(line),
        qty: units,
        reason,
        comment: comment.trim(),
        photos,
        refundMethod: refund.method,
      });
      toast.success("Return requested. We will tell you when it is approved.");
      onRequested();
      onClose();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Your return could not be sent. Please try again.");
      setIsSending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && !isSending && onClose()}>
      <DialogContent className={DIALOG}>
        <div className="flex items-center gap-4 pr-6">
          {line.image && <img src={line.image} alt="" className="h-20 w-16 shrink-0 rounded-xl object-cover" />}
          <div className="min-w-0">
            <DialogTitle className="font-serif text-xl">Return this piece</DialogTitle>
            <DialogDescription className="mt-1 line-clamp-2 text-sm">{line.name}, size {sizesOf(line)}</DialogDescription>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-5">
          <fieldset className="space-y-1">
            <legend className="mb-1 text-sm font-semibold text-foreground">Why are you returning it?</legend>
            {REASONS.map((text) => (
              <label key={text} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 text-sm text-foreground hover:bg-foreground/5">
                <input type="radio" name="return-reason" value={text} checked={reason === text} onChange={() => setReason(text)} className="h-4 w-4 accent-[var(--color-accent)]" />
                {text}
              </label>
            ))}
          </fieldset>
          {maxUnits > 1 && (
            <label className="block space-y-2">
              <span className="text-sm font-semibold text-foreground">How many?</span>
              <select value={units} onChange={(event) => setUnits(Number(event.target.value))} className={FIELD}>
                {Array.from({ length: maxUnits }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
              </select>
            </label>
          )}
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-foreground">Tell us more <span className="font-normal text-muted-foreground">(optional)</span></span>
            <textarea rows={3} maxLength={500} value={comment} onChange={(event) => setComment(event.target.value)} className={FIELD} />
          </label>
          {PHOTO_REASONS.has(reason) && <PhotoPicker photos={photos} onChange={setPhotos} />}
          <p className="rounded-xl bg-accent/10 p-4 text-sm leading-relaxed text-foreground">
            <strong className="tabular-nums">{formatMoney(refundFor(order, line, units))}</strong> goes {refund.text}.
          </p>
          {problem && <p role="alert" className="text-sm text-rose-500">{problem}</p>}
          <button type="submit" disabled={isSending} className={`${PRIMARY} w-full`}>
            {isSending && <Loader2 className="h-4 w-4 animate-spin" />}
            {isSending ? "Sending" : "Request return"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
