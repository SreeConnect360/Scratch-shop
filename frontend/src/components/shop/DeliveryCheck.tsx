import { useEffect, useState } from "react";
import { Loader2, Truck } from "@/components/icons";
import { checkDelivery, isPincode, readSavedPincode, savePincode, type DeliveryAnswer } from "@/lib/delivery-estimate";

/** The real arrival day for the shopper's pincode. It is remembered for the next product. */
export function DeliveryCheck({ homePincode }: { homePincode?: string }) {
  const [pincode, setPincode] = useState("");
  const [answer, setAnswer] = useState<DeliveryAnswer | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  const check = async (wanted: string) => {
    setIsChecking(true);
    setProblem(null);
    setAnswer(null);
    try {
      setAnswer(await checkDelivery(wanted));
      savePincode(wanted);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The delivery date could not be checked. Please try again.");
    } finally {
      setIsChecking(false);
    }
  };

  useEffect(() => {
    const known = readSavedPincode() || homePincode || "";
    if (!isPincode(known)) return;
    setPincode(known);
    void check(known);
  }, [homePincode]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isPincode(pincode)) void check(pincode);
    else setProblem("Enter a 6-digit pincode.");
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border/60 bg-card/30 p-4">
      <label htmlFor="delivery-pincode" className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Truck className="h-5 w-5 text-accent" /> When will it arrive?
      </label>
      <div className="flex gap-2">
        <input
          id="delivery-pincode"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          placeholder="Your pincode"
          value={pincode}
          onChange={(event) => setPincode(event.target.value.replace(/\D/g, ""))}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-foreground/20 bg-background px-4 text-base text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none sm:text-sm"
        />
        <button type="submit" disabled={isChecking} className="inline-flex min-h-11 min-w-24 cursor-pointer items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-black transition hover:brightness-105 disabled:opacity-60">
          {isChecking ? <Loader2 aria-label="Checking" className="h-5 w-5 animate-spin" /> : "Check"}
        </button>
      </div>
      <p aria-live="polite" className={answer?.isAvailable ? "text-sm font-semibold text-emerald-600 dark:text-emerald-400" : problem ? "text-sm text-rose-500" : "text-sm text-foreground"}>
        {answer?.text ?? problem}
      </p>
    </form>
  );
}
