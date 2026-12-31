import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "@/components/icons";
import { usePortal, type PortalUser } from "@/lib/portal-state";
import { FIELD, SECONDARY } from "./styles";

/** Moves the value of a gift card into the wallet. */
export function GiftCardForm({ user }: { user: PortalUser }) {
  const { redeemWalletGiftCard } = usePortal();
  const [code, setCode] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const redeem = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!code.trim()) return setProblem("Enter the code of your gift card.");
    setIsAdding(true);
    setProblem(null);
    try {
      const { success, message } = await redeemWalletGiftCard(user.id, code.trim().toUpperCase());
      if (!success) return setProblem(message);
      toast.success(message);
      setCode("");
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <form onSubmit={redeem} className="space-y-3">
      <label htmlFor="gift-card" className="text-sm font-semibold text-foreground">Add a gift card</label>
      <div className="flex gap-2">
        <input id="gift-card" autoComplete="off" autoCapitalize="characters" placeholder="Gift card code" value={code} onChange={(event) => setCode(event.target.value)} className={`${FIELD} min-w-0 flex-1 uppercase placeholder:normal-case`} />
        <button type="submit" disabled={isAdding} className={`${SECONDARY} min-w-28`}>{isAdding ? <Loader2 aria-label="Adding" className="h-5 w-5 animate-spin" /> : "Add card"}</button>
      </div>
      {problem && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{problem}</p>}
    </form>
  );
}
