import type { Ref } from "react";
import { AddMoney } from "@/components/account/AddMoney";
import { GiftCardForm } from "@/components/account/GiftCardForm";
import { PRIMARY, SECONDARY } from "@/components/account/styles";
import { CheckCircle2, CreditCard, Loader2, Truck, Wallet, type ShopIcon } from "@/components/icons";
import { formatMoney } from "@/lib/my-orders";
import type { PortalUser } from "@/lib/portal-state";
import { cn } from "@/lib/utils";

/** One way for the whole order; an order is never split between two. */
export type PayMethod = "online" | "wallet" | "cash";

interface PaymentStepProps {
  user: PortalUser;
  total: number;
  balance: number;
  /** Every piece in the order allows cash on delivery. */
  allowsCash: boolean;
  method: PayMethod;
  onMethod: (method: PayMethod) => void;
  isPlacing: boolean;
  payButton: Ref<HTMLButtonElement>;
  onPay: () => void;
  onBack: () => void;
}

export function PaymentStep({ user, total, balance, allowsCash, method, onMethod, isPlacing, payButton, onPay, onBack }: PaymentStepProps) {
  const missing = Math.max(0, total - balance);
  const ways: { id: PayMethod; label: string; hint: string; icon: ShopIcon }[] = [
    { id: "online", label: "Pay online", hint: "UPI, cards, net banking", icon: CreditCard },
    { id: "wallet", label: "ReeVibes wallet", hint: `${formatMoney(balance)} available`, icon: Wallet },
    ...(allowsCash ? [{ id: "cash" as const, label: "Cash on delivery", hint: "Pay when it arrives", icon: Truck }] : []),
  ];
  const buttonText = method === "cash" ? "Place order" : method === "wallet" ? `Pay ${formatMoney(total)} from wallet` : `Pay ${formatMoney(total)}`;

  return (
    <section aria-labelledby="payment-title" className="liquid-glass motion-rise space-y-6 p-5 sm:p-6">
      <h2 id="payment-title" className="font-serif text-2xl">How do you want to pay?</h2>

      <div role="radiogroup" aria-labelledby="payment-title" className={cn("grid gap-3", ways.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
        {ways.map(({ id, label, hint, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={method === id}
            onClick={() => onMethod(id)}
            className={cn("flex min-h-20 cursor-pointer items-center gap-4 rounded-2xl border p-4 text-left transition-colors", method === id ? "border-accent bg-accent/10" : "border-foreground/15 hover:border-accent/60")}
          >
            <Icon aria-hidden="true" className="h-7 w-7 shrink-0 text-accent" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{label}</span>
              <span className="mt-0.5 block text-[13px] tabular-nums text-muted-foreground">{hint}</span>
            </span>
            <CheckCircle2 aria-hidden="true" className={cn("h-5 w-5 shrink-0", method === id ? "text-accent" : "text-transparent")} />
          </button>
        ))}
      </div>

      {method === "wallet" && (
        <div className="motion-rise space-y-5 rounded-2xl border border-foreground/15 p-4 sm:p-5">
          {missing > 0 ? (
            <p role="status" className="text-sm leading-relaxed text-foreground">
              This order costs {formatMoney(total)} and your wallet holds {formatMoney(balance)}. <strong className="font-semibold">Add {formatMoney(missing)} to continue</strong>, or choose Pay online.
            </p>
          ) : (
            <p role="status" className="text-sm leading-relaxed text-foreground">After this order {formatMoney(balance - total)} stays in your wallet.</p>
          )}
          <div className="grid gap-6 lg:grid-cols-2">
            <AddMoney key={missing > 0 ? "short" : "enough"} user={user} missing={missing} />
            <GiftCardForm user={user} />
          </div>
        </div>
      )}
      {method === "cash" && <p role="status" className="text-sm text-foreground">Keep {formatMoney(total)} ready. The courier collects it when your order arrives.</p>}

      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onBack} disabled={isPlacing} className={SECONDARY}>Back to address</button>
        <button ref={payButton} type="button" aria-busy={isPlacing} onClick={onPay} disabled={isPlacing || (method === "wallet" && missing > 0)} className={cn(PRIMARY, "max-sm:flex-1")}>
          {isPlacing && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
          {buttonText}
        </button>
      </div>
    </section>
  );
}
