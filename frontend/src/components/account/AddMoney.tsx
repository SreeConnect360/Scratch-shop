import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "@/components/icons";
import { formatMoney } from "@/lib/my-orders";
import { usePortal, type PortalUser } from "@/lib/portal-state";
import { cn } from "@/lib/utils";
import { addMoneyToWallet, LARGEST_TOP_UP, readTopUp, TOP_UP_CHOICES } from "@/lib/wallet-topup";
import { FIELD, PRIMARY } from "./styles";

interface AddMoneyProps {
  user: PortalUser;
  /** What an order still needs; offered first. */
  missing?: number;
}

/** Adds money to the wallet through the payment window. */
export function AddMoney({ user, missing = 0 }: AddMoneyProps) {
  const { setWalletBalance } = usePortal();
  const needed = Math.ceil(missing);
  const [typed, setTyped] = useState(needed > 0 ? String(needed) : "");
  const [isPaying, setIsPaying] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const choices = [...new Set([...(needed > 0 ? [needed] : []), ...TOP_UP_CHOICES])].slice(0, 4);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const amount = readTopUp(typed);
    if (amount === null) return setProblem(`Enter a whole amount from ₹1 to ${formatMoney(LARGEST_TOP_UP)}.`);
    setProblem(null);
    setIsPaying(true);
    try {
      const balance = await addMoneyToWallet(user, amount, setProblem);
      if (balance === null) return;
      setWalletBalance(user.id, balance);
      setProblem(null);
      setTyped("");
      toast.success(`${formatMoney(amount)} is in your wallet.`);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The payment could not start. Please try again.");
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <label htmlFor="add-money" className="text-sm font-semibold text-foreground">Add money</label>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <button key={choice} type="button" aria-pressed={typed === String(choice)} onClick={() => setTyped(String(choice))} className={cn("min-h-11 cursor-pointer rounded-full border px-4 text-sm font-semibold tabular-nums transition-colors", typed === String(choice) ? "border-accent bg-accent/15 text-foreground" : "border-foreground/20 text-muted-foreground hover:border-accent hover:text-foreground")}>
            {formatMoney(choice)}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <input id="add-money" inputMode="numeric" autoComplete="off" placeholder="Amount in ₹" value={typed} onChange={(event) => setTyped(event.target.value.replace(/\D/g, "").slice(0, 5))} className={`${FIELD} min-w-0 flex-1 tabular-nums`} />
        <button type="submit" disabled={isPaying} className={`${PRIMARY} min-w-28`}>{isPaying ? <Loader2 aria-label="Opening the payment" className="h-5 w-5 animate-spin" /> : "Add money"}</button>
      </div>
      {problem && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{problem}</p>}
    </form>
  );
}
