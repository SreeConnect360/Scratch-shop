import { CustomerPhoto } from "@/components/shop/CustomerPhoto";
import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { ProgressTimeline } from "@/components/shop/ProgressTimeline";
import { getReturnTimeline } from "@/lib/customer-timeline";
import { formatDay, formatMoney, isReturnOpen, refreshReturn, type MyReturn } from "@/lib/my-orders";
import { cn } from "@/lib/utils";
import { TrackingList } from "./TrackingList";
import { CARD } from "./styles";

interface ReturnCardProps {
  entry: MyReturn;
  image: string | undefined;
  onReturn: (entry: MyReturn) => void;
}

const NEXT: Record<string, string> = {
  "return requested": "We are looking at your request. This usually takes a day.",
  "return approved": "Approved. A courier will collect the piece from your address.",
  "pickup scheduled": "Keep the piece packed. The courier is coming to collect it.",
  "in transit": "The piece is on its way back to us.",
  "item received": "We have the piece and are checking it. Your refund comes next.",
  "refund processing": "Your refund is being sent.",
  "refund failed": "The bank did not accept the refund. We are sending it again.",
  "pickup cancelled": "The courier could not collect it. We are arranging a new pickup.",
};

export function ReturnCard({ entry, image, onReturn }: ReturnCardProps) {
  const isOpen = isReturnOpen(entry);
  const status = entry.status.toLowerCase();

  useEffect(() => {
    if (isOpen) refreshReturn(entry.id).then(onReturn).catch((error) => console.warn("The return could not be refreshed:", error));
  }, [entry.id, isOpen, onReturn]);

  return (
    <li className={cn(CARD, "space-y-5 p-4 sm:p-6")}>
      <div className="flex gap-4">
        {image && <img src={image} alt="" loading="lazy" className="h-24 w-20 shrink-0 rounded-xl object-cover" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-semibold text-foreground">{entry.productName}</h2>
            <span className="shrink-0 font-semibold tabular-nums">{formatMoney(entry.refundAmount)}</span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground first-letter:uppercase">{[entry.selectedSize && `Size ${entry.selectedSize}`, `quantity ${entry.qty}`, entry.reason].filter(Boolean).join(", ")}</p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Asked {formatDay(entry.requestedAt)} for order{" "}
            <Link to="/orders" search={{ order: entry.orderId } as never} className="font-semibold text-accent hover:underline">{entry.orderId}</Link>
          </p>
        </div>
      </div>
      {status === "rejected" ? (
        <p className="rounded-xl bg-rose-500/10 p-4 text-sm leading-relaxed text-foreground">This return was not accepted. {entry.rejectionReason}</p>
      ) : (
        <>
          <ProgressTimeline label="Return progress" timeline={getReturnTimeline(entry.status)} />
          {NEXT[status] && <p className="text-sm text-foreground">{NEXT[status]}</p>}
        </>
      )}
      {status === "refund completed" && (
        <p className="rounded-xl bg-emerald-500/10 p-4 text-sm leading-relaxed text-foreground">
          {formatMoney(entry.refundAmount)} was sent {entry.refundDate ? `on ${formatDay(entry.refundDate) || entry.refundDate}` : "back to you"}.
          {entry.refundReference && <> Reference: <span className="font-mono text-[13px]">{entry.refundReference}</span></>}
        </p>
      )}
      {entry.events.length > 1 && <TrackingList events={entry.events} />}
      {entry.photos.length > 0 && (
        <div className="flex gap-3">
          {entry.photos.map((photo, index) => <CustomerPhoto key={photo} photo={photo} alt={`Your photo ${index + 1}`} loading="lazy" className="h-16 w-16 rounded-xl object-cover" />)}
        </div>
      )}
    </li>
  );
}
