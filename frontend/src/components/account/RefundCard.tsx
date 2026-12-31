import { ProgressTimeline } from "@/components/shop/ProgressTimeline";
import { getRefundTimeline } from "@/lib/customer-timeline";
import { formatDay, formatMoney, type OrderRefund } from "@/lib/my-orders";
import { cn } from "@/lib/utils";
import { CARD } from "./styles";

const isWallet = ({ to }: OrderRefund): boolean => /wallet/i.test(to ?? "");

function describe(refund: OrderRefund): string {
  const amount = formatMoney(refund.amount);
  const account = isWallet(refund) ? "your ReeVibes wallet" : refund.to && refund.to !== "Original payment" ? `your ${refund.to}` : "the account you paid with";
  if (refund.status === "Completed") {
    const day = formatDay(refund.doneAt);
    return isWallet(refund)
      ? `${amount} is in ${account}. You can use it now.`
      : `${amount} was sent back to ${account}${day ? ` on ${day}` : ""}. If you do not see it yet, your bank may need up to 7 working days.`;
  }
  if (refund.status === "Failed") return `The bank did not accept ${amount} for ${account}. We are looking into it and will send it again. You do not have to do anything.`;
  return `${amount} is going back to ${account}. This usually takes up to 3 days. We tell you when it is done.`;
}

/** Where the money of a cancelled order is. */
export function RefundCard({ refund }: { refund: OrderRefund }) {
  return (
    <section aria-label="Refund" className={cn(CARD, "space-y-4 p-5 sm:p-6")}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-serif text-xl font-bold">{refund.status === "Completed" ? "Refunded" : "Your refund"}</h2>
        <span className="font-serif text-xl font-bold tabular-nums">{formatMoney(refund.amount)}</span>
      </div>
      <ProgressTimeline label="Refund progress" timeline={getRefundTimeline(refund.status)} />
      <p aria-live="polite" className="text-sm leading-relaxed text-foreground">{describe(refund)}</p>
      {refund.reference && <p className="text-[13px] text-muted-foreground">Reference: <span className="break-all font-mono">{refund.reference}</span></p>}
    </section>
  );
}
