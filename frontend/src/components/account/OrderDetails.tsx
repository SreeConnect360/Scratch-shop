import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Copy, ExternalLink, FileText, MapPin, Star, Truck } from "@/components/icons";
import { ProgressTimeline } from "@/components/shop/ProgressTimeline";
import { getOrderTimeline } from "@/lib/customer-timeline";
import { openDocument } from "@/lib/documents";
import {
  canCancel, formatDay, formatMoney, headlineOf, isDelivered, isOnItsWay, lineTotal, placeOf, refreshOrder, returnableUnits, returnDaysLeft,
  sizesOf, todayInIndia, unitsOf, type MyOrder, type MyPurchase, type MyReturn, type OrderLine,
} from "@/lib/my-orders";
import { getProductSlug } from "@/lib/slug";
import { cn } from "@/lib/utils";
import { CancelDialog } from "./CancelDialog";
import { RefundCard } from "./RefundCard";
import { ReturnDialog } from "./ReturnDialog";
import { TrackingList } from "./TrackingList";
import { CARD, SECONDARY } from "./styles";

const ASK_COURIER_EVERY_MS = 150_000;

interface OrderDetailsProps {
  order: MyOrder;
  returns: MyReturn[];
  purchases: MyPurchase[];
  onReview: (purchase: MyPurchase) => void;
  onOrder: (order: MyOrder) => void;
  onChanged: () => void;
}

export function OrderDetails({ order, returns, purchases, onReview, onOrder, onChanged }: OrderDetailsProps) {
  const [returning, setReturning] = useState<OrderLine | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const moving = isOnItsWay(order);

  useEffect(() => {
    if (!moving) return;
    const ask = () => {
      if (!document.hidden) refreshOrder(order.id).then(onOrder).catch((error) => console.warn("Tracking could not be refreshed:", error));
    };
    ask();
    const timer = setInterval(ask, ASK_COURIER_EVERY_MS);
    return () => clearInterval(timer);
  }, [order.id, moving, onOrder]);

  const daysLeft = returnDaysLeft(order, Date.now());
  const paid = order.walletAmountUsed + order.razorpayAmountPaid;
  const listed = order.lines.reduce((sum, line) => sum + lineTotal(line), 0);
  const { deliverTo } = order;
  const place = placeOf(order);

  const openInvoice = async () => {
    try {
      await openDocument(`/api/orders/${encodeURIComponent(order.id)}/print-invoice`, `Invoice ${order.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The invoice could not be opened.");
    }
  };

  const copyNumber = () =>
    navigator.clipboard.writeText(order.trackingNumber ?? "").then(
      () => toast.success("Tracking number copied."),
      () => toast.error("The number could not be copied."),
    );

  return (
    <div className="motion-stagger space-y-6">
      <Link to="/orders" search={{ tab: "history" } as never} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> All orders
      </Link>

      <section aria-label="Tracking" className={cn(CARD, "space-y-6 p-5 sm:p-6")}>
        <div>
          <h2 aria-live="polite" className="font-serif text-xl font-bold sm:text-2xl">{headlineOf(order, todayInIndia())}</h2>
          <p className="mt-1 text-sm text-muted-foreground">Order {order.id}, placed {formatDay(order.placedAt)}</p>
          {order.cancelReason && <p className="mt-2 text-sm text-foreground">Reason: {order.cancelReason}</p>}
        </div>
        <ProgressTimeline label="Delivery progress" timeline={getOrderTimeline(order.status)} />
        {place && (
          <p className="flex items-start gap-2 text-sm text-foreground">
            <MapPin className="h-5 w-5 shrink-0 text-accent" />
            <span>Last seen in <strong className="font-semibold">{place}</strong>, on its way to {[deliverTo.city, deliverTo.pincode].filter(Boolean).join(" ")}</span>
          </p>
        )}
        {order.trackingNumber && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-foreground">
            <Truck className="h-5 w-5 text-accent" />
            {order.courierPartner ?? "Courier"}
            <button type="button" onClick={copyNumber} className="inline-flex min-h-11 cursor-pointer items-center gap-2 font-mono text-[13px] text-muted-foreground hover:text-accent">
              {order.trackingNumber} <Copy className="h-4 w-4" /><span className="sr-only">Copy tracking number</span>
            </button>
            {order.trackingUrl && (
              <a href={order.trackingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-accent underline-offset-4 hover:underline">
                Track with the courier <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </p>
        )}
        <TrackingList events={order.events} />
      </section>

      {order.refund && <RefundCard refund={order.refund} />}

      <section aria-label="Pieces in this order" className={cn(CARD, "divide-y divide-foreground/10")}>
        {order.lines.map((line, index) => {
          const purchase = isDelivered(order) ? purchases.find(({ productId }) => productId === line.productId) : undefined;
          const left = returnableUnits(line, order, returns);
          const sentBack = returns.find((entry) => entry.orderId === order.id && entry.productId === line.productId);
          return (
            <div key={`${line.productId}-${index}`} className="flex gap-4 p-4 sm:p-5">
              {line.image && <img src={line.image} alt="" loading="lazy" className="h-24 w-20 shrink-0 rounded-xl object-cover" />}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <Link to="/product/$productId" params={{ productId: getProductSlug({ id: line.productId, name: line.name }) }} className="font-semibold text-foreground hover:text-accent">{line.name}</Link>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{formatMoney(lineTotal(line))}</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">Size {sizesOf(line)}, quantity {unitsOf(line)}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {purchase && (
                    <button type="button" onClick={() => onReview(purchase)} className={SECONDARY}>
                      <Star className={cn("h-4 w-4", purchase.review && "text-amber-400")} />
                      {purchase.review ? `You gave ${purchase.review.rating} of 5` : "Rate and review"}
                    </button>
                  )}
                  {sentBack ? (
                    <Link to="/orders" search={{ tab: "returns" } as never} className={SECONDARY}>Return: {sentBack.status}</Link>
                  ) : daysLeft > 0 && left > 0 && (
                    <button type="button" onClick={() => setReturning(line)} className={SECONDARY}>Return</button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {isDelivered(order) && (
          <p className="px-4 py-3 text-[13px] text-muted-foreground sm:px-5">
            {daysLeft > 0 ? `You can return pieces for ${daysLeft} more ${daysLeft === 1 ? "day" : "days"}.` : "The 7 days for returns are over."}
          </p>
        )}
      </section>

      <div className="grid gap-6 sm:grid-cols-2">
        <section aria-label="Delivery address" className={cn(CARD, "p-5")}>
          <h3 className="flex items-center gap-2 font-semibold"><MapPin className="h-5 w-5 text-accent" /> {isDelivered(order) ? "Delivered to" : "Delivery address"}</h3>
          <address className="mt-3 text-sm not-italic leading-relaxed text-muted-foreground">
            <span className="block font-semibold text-foreground">{deliverTo.name}</span>
            {[deliverTo.street, deliverTo.city, [deliverTo.state, deliverTo.pincode].filter(Boolean).join(" ")].filter(Boolean).map((text) => <span key={text} className="block">{text}</span>)}
            {deliverTo.phone && <span className="mt-1 block">{deliverTo.phone}</span>}
          </address>
        </section>
        <section aria-label="Payment" className={cn(CARD, "p-5")}>
          <h3 className="font-semibold">Payment</h3>
          <dl className="mt-3 space-y-1.5 text-sm">
            <Row label="Items" value={formatMoney(listed)} />
            {listed > order.total && <Row label="Discount" value={`−${formatMoney(listed - order.total)}`} />}
            <Row label="Delivery" value="Free" />
            {order.walletAmountUsed > 0 && <Row label="From wallet" value={formatMoney(order.walletAmountUsed)} />}
            {order.razorpayAmountPaid > 0 && <Row label="Paid online" value={formatMoney(order.razorpayAmountPaid)} />}
            {paid === 0 && <Row label="How" value={order.paymentMethod ?? "Cash on delivery"} />}
            <div className="border-t border-foreground/10 pt-2"><Row label="Total" value={formatMoney(order.total)} isStrong /></div>
            {order.paymentDetail && <Row label="Paid with" value={order.paymentDetail} />}
            {order.paymentStatus && order.paymentStatus !== "Paid" && !order.refund && <Row label="Status" value={order.paymentStatus} />}
          </dl>
        </section>
      </div>

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => void openInvoice()} className={SECONDARY}><FileText className="h-4 w-4" /> Invoice</button>
        <Link to="/contact" className={SECONDARY}>Get help</Link>
        {canCancel(order) && <button type="button" onClick={() => setIsCancelling(true)} className={cn(SECONDARY, "hover:border-rose-500 hover:text-rose-500")}>Cancel order</button>}
      </div>

      {returning && <ReturnDialog order={order} line={returning} maxUnits={returnableUnits(returning, order, returns)} onClose={() => setReturning(null)} onRequested={onChanged} />}
      {isCancelling && <CancelDialog order={order} onClose={() => setIsCancelling(false)} onCancelled={(cancelled) => { onOrder(cancelled); onChanged(); }} />}
    </div>
  );
}

function Row({ label, value, isStrong }: { label: string; value: string; isStrong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", isStrong ? "font-bold text-foreground" : "text-muted-foreground")}>
      <dt>{label}</dt>
      <dd className="text-right tabular-nums text-foreground">{value}</dd>
    </div>
  );
}
