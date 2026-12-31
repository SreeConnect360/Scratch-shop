import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiDelete, apiPut } from "@/lib/auth-session";
import type { Product } from "@/lib/data";
import { formatRupees, getProductPricing } from "@/lib/product-pricing";
import { placesLeft, withoutOffer, type QuickOffer } from "@/lib/quick-offer";
import { cn } from "@/lib/utils";
import { AdminField, FIELD_CLASS } from "../AdminField";
import { ActionButton, useAction } from "../fulfillment/shared";

const CUSTOMER_CHOICES = [5, 10, 25, 50, 100];
const DEFAULT_CUSTOMERS = 10;
const DEFAULT_CUT = 0.8;
const MOST_CUSTOMERS = 100_000;

interface QuickOfferDialogProps {
  product: Product;
  onSaved: (offer: QuickOffer | undefined) => void;
  onClose: () => void;
}

const offerPath = (id: string) => `/api/products/${encodeURIComponent(id)}/offer`;

/** A lower price for the first few customers. The usual price returns by itself when they have bought. */
export function QuickOfferDialog({ product, onSaved, onClose }: QuickOfferDialogProps) {
  const usual = getProductPricing(withoutOffer(product)).priceValue;
  const { offer } = product;
  const isRunning = Boolean(offer && placesLeft(offer) > 0);
  const [price, setPrice] = useState(String(offer?.price ?? Math.max(1, Math.round(usual * DEFAULT_CUT))));
  const [customers, setCustomers] = useState(String(offer?.limit ?? DEFAULT_CUSTOMERS));
  const { busy, run } = useAction();

  const amount = Number(price);
  const count = Number(customers);
  const isPriceRight = Number.isInteger(amount) && amount >= 1 && amount < usual;
  const isCountRight = Number.isInteger(count) && count >= 1 && count <= MOST_CUSTOMERS;
  const digits = (text: string) => text.replace(/\D/g, "");

  const start = async (event: React.FormEvent) => {
    event.preventDefault();
    const isDone = await run("start", () => apiPut<QuickOffer>(offerPath(product.id), { price: amount, customers: count }), (saved) => {
      onSaved({ ...saved, price: Number(saved.price) });
      return `${product.name} costs ${formatRupees(amount)} for the next ${count} ${count === 1 ? "customer" : "customers"}.`;
    });
    if (isDone) onClose();
  };

  const end = async () => {
    const isDone = await run("end", () => apiDelete(offerPath(product.id)), () => {
      onSaved(undefined);
      return `${product.name} is back at ${formatRupees(usual)}.`;
    });
    if (isDone) onClose();
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Quick offer</DialogTitle>
          <DialogDescription>{product.name}, usually {formatRupees(usual)}</DialogDescription>
        </DialogHeader>
        {offer && (
          <p role="status" className="rounded-lg border border-border-subtle p-3 text-sm">
            {isRunning
              ? `Running at ${formatRupees(offer.price)}: ${offer.used} of ${offer.limit} customers have bought, ${placesLeft(offer)} left.`
              : `The last offer at ${formatRupees(offer.price)} is finished: all ${offer.limit} customers have bought.`}
          </p>
        )}
        <form onSubmit={start} className="space-y-5">
          <div className="space-y-3">
            <AdminField label="Offer price (₹)" error={price && !isPriceRight ? `Choose a whole amount below ${formatRupees(usual)}.` : undefined}>
              <input inputMode="numeric" value={price} onChange={(event) => setPrice(digits(event.target.value))} className={cn(FIELD_CLASS, "tabular-nums")} aria-invalid={!isPriceRight} />
            </AdminField>
            <input type="range" aria-label="Offer price" min={1} max={Math.max(1, usual - 1)} value={isPriceRight ? amount : usual - 1} onChange={(event) => setPrice(event.target.value)} className="h-8 w-full cursor-pointer accent-accent" />
            <p className="flex justify-between text-xs tabular-nums text-muted-foreground"><span>₹1</span><span>{isPriceRight && `${Math.round(((usual - amount) / usual) * 100)}% off`}</span><span>{formatRupees(usual)}</span></p>
          </div>
          <div className="space-y-3">
            <AdminField label="For how many customers" hint="Each order counts as one customer. A cancelled order gives its place back." error={customers && !isCountRight ? "Enter how many customers get this price." : undefined}>
              <input inputMode="numeric" value={customers} onChange={(event) => setCustomers(digits(event.target.value))} className={cn(FIELD_CLASS, "tabular-nums")} aria-invalid={!isCountRight} />
            </AdminField>
            <div className="flex flex-wrap gap-2">
              {CUSTOMER_CHOICES.map((choice) => (
                <button key={choice} type="button" aria-pressed={count === choice} onClick={() => setCustomers(String(choice))} className={cn("min-h-10 min-w-12 cursor-pointer rounded-lg border px-3 text-sm tabular-nums transition-colors", count === choice ? "border-accent bg-accent/10 text-foreground" : "border-foreground/15 text-muted-foreground hover:text-foreground")}>{choice}</button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            {offer && <ActionButton variant="danger" isBusy={busy === "end"} onClick={() => void end()}>{isRunning ? "End offer now" : "Remove"}</ActionButton>}
            <ActionButton type="submit" variant="accent" isBusy={busy === "start"} disabled={!isPriceRight || !isCountRight}>{isRunning ? "Start again with these" : "Start offer"}</ActionButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
