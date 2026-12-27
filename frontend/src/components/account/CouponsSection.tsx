import { useState } from "react";
import { toast } from "sonner";
import { Copy, Loader2, Wallet } from "@/components/icons";
import { formatDay, formatMoney } from "@/lib/my-orders";
import { usePortal, type PortalUser } from "@/lib/portal-state";
import { isCouponValid, type SupabaseShopCoupon } from "@/lib/supabase-coupons";
import { CARD, FIELD, PRIMARY } from "./styles";

const offer = ({ type, discount }: SupabaseShopCoupon): string =>
  type === "percentage" ? `${discount}% off` : type === "fixed" ? `${formatMoney(Number(discount))} off` : `${formatMoney(Number(discount))} back to your wallet`;

const appliesTo = ({ brand, productType }: SupabaseShopCoupon): string =>
  brand || productType ? `On ${[brand, productType].filter(Boolean).join(" ")}` : "On everything";

const lastDay = ({ expiryDate }: SupabaseShopCoupon): string =>
  !expiryDate || expiryDate === "unlimited" ? "No end date" : `Until ${formatDay(expiryDate) || expiryDate}`;

export function CouponsSection({ user }: { user: PortalUser }) {
  const { state, redeemWalletGiftCard } = usePortal();
  const [code, setCode] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const coupons = (state.coupons ?? []).filter(isCouponValid);
  const balance = state.wallets[user.id] ?? user.walletBalance ?? 0;

  const redeem = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!code.trim()) {
      setProblem("Enter the code of your gift card.");
      return;
    }
    setIsAdding(true);
    setProblem(null);
    try {
      const { success, message } = await redeemWalletGiftCard(user.id, code.trim().toUpperCase());
      if (!success) {
        setProblem(message);
        return;
      }
      toast.success(message);
      setCode("");
    } finally {
      setIsAdding(false);
    }
  };

  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(() => toast.success(`${text} copied.`), () => toast.error("The code could not be copied."));

  return (
    <>
      <section aria-label="Wallet" className={`${CARD} grid gap-6 p-5 sm:grid-cols-2 sm:p-6`}>
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"><Wallet className="h-5 w-5 text-accent" /> Wallet</h2>
          <p className="mt-2 font-serif text-4xl font-bold tabular-nums text-foreground">{formatMoney(balance)}</p>
          <p className="mt-1 text-sm text-muted-foreground">Use it at checkout. Gift cards and some refunds arrive here.</p>
        </div>
        <form onSubmit={redeem} className="space-y-2">
          <label htmlFor="gift-card" className="text-sm font-semibold text-foreground">Add a gift card</label>
          <div className="flex gap-2">
            <input id="gift-card" autoComplete="off" autoCapitalize="characters" placeholder="Gift card code" value={code} onChange={(event) => setCode(event.target.value)} className={`${FIELD} min-w-0 flex-1 uppercase placeholder:normal-case`} />
            <button type="submit" disabled={isAdding} className={`${PRIMARY} min-w-20`}>{isAdding ? <Loader2 aria-label="Adding" className="h-5 w-5 animate-spin" /> : "Add"}</button>
          </div>
          {problem && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{problem}</p>}
        </form>
      </section>
      <section aria-labelledby="coupon-list" className="space-y-4">
        <h2 id="coupon-list" className="font-serif text-xl font-bold">Coupons</h2>
        {coupons.length === 0 ? (
          <p className={`${CARD} p-6 text-base text-foreground`}>There are no coupons right now. We send a notification when there is one.</p>
        ) : (
          <ul className="motion-stagger grid gap-4 sm:grid-cols-2">
            {coupons.map((coupon) => (
              <li key={coupon.code} className={`${CARD} flex items-center justify-between gap-4 p-5`}>
                <div className="min-w-0">
                  <p className="font-serif text-lg font-bold text-foreground">{offer(coupon)}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{appliesTo(coupon)}. {lastDay(coupon)}.</p>
                </div>
                <button type="button" onClick={() => void copy(coupon.code)} className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-accent px-4 font-mono text-sm font-bold text-accent transition hover:bg-accent/10">
                  {coupon.code} <Copy className="h-4 w-4" /><span className="sr-only">Copy code</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
