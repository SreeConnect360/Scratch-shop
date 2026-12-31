import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "@/components/icons";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cancelMyOrder, formatMoney, type MyOrder } from "@/lib/my-orders";
import { DIALOG, FIELD, PRIMARY } from "./styles";

const REASONS = ["I ordered by mistake", "I changed my mind", "I found something else", "I will buy it later", "Other"];

interface CancelDialogProps {
  order: MyOrder;
  onClose: () => void;
  onCancelled: (order: MyOrder) => void;
}

export function CancelDialog({ order, onClose, onCancelled }: CancelDialogProps) {
  const [reason, setReason] = useState(REASONS[0]);
  const [note, setNote] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSending(true);
    try {
      onCancelled(await cancelMyOrder(order.id, reason, note.trim()));
      toast.success("Your order is cancelled.");
      onClose();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The order could not be cancelled. Please try again.");
      setIsSending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && !isSending && onClose()}>
      <DialogContent className={DIALOG}>
        <div className="pr-6">
          <DialogTitle className="font-serif text-xl">Cancel this order?</DialogTitle>
          <DialogDescription className="mt-1 text-sm leading-relaxed">
            {order.walletAmountUsed > 0 && "Your money comes back to your wallet at once. "}
            {order.razorpayAmountPaid > 0 && `We send ${formatMoney(order.razorpayAmountPaid)} back to ${order.paymentDetail ? `your ${order.paymentDetail}` : "the account you paid with"}, usually within 3 days.`}
          </DialogDescription>
        </div>
        <form onSubmit={submit} className="space-y-5">
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-foreground">Reason</span>
            <select value={reason} onChange={(event) => setReason(event.target.value)} className={FIELD}>
              {REASONS.map((text) => <option key={text}>{text}</option>)}
            </select>
          </label>
          {reason === "Other" && (
            <label className="block space-y-2">
              <span className="text-sm font-semibold text-foreground">What happened?</span>
              <textarea required rows={3} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} className={FIELD} />
            </label>
          )}
          {problem && <p role="alert" className="text-sm text-rose-500">{problem}</p>}
          <button type="submit" disabled={isSending} className={`${PRIMARY} w-full`}>
            {isSending && <Loader2 className="h-4 w-4 animate-spin" />}
            {isSending ? "Cancelling" : "Cancel order"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
