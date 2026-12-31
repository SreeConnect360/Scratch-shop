import { useEffect, useId, useState } from "react";
import { ChevronDown, Loader2, MapPin, Truck } from "@/components/icons";
import { checkDelivery, isPincode, readChosenPincode, saveChosenPincode, type DeliveryAnswer } from "@/lib/delivery-estimate";

export interface DeliveryPlace {
  pincode: string;
  city: string;
  name: string;
}

const OTHER = "other";
const PINCODE_LENGTH = 6;
const FIELD = "min-h-11 min-w-0 flex-1 rounded-xl border border-foreground/20 bg-background px-4 text-base text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none sm:text-sm";

/**
 * The real arrival day. It starts with the customer's first saved address, and stays with the address or the pincode
 * they choose instead, also on the next product.
 */
export function DeliveryCheck({ places }: { places: readonly DeliveryPlace[] }) {
  const id = useId();
  const [pincode, setPincode] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [answer, setAnswer] = useState<DeliveryAnswer | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const home = places[0]?.pincode ?? "";
  const isSavedPlace = places.some((place) => place.pincode === pincode);
  const showsField = places.length === 0 || isTyping || (pincode !== "" && !isSavedPlace);

  const check = async (wanted: string) => {
    setIsChecking(true);
    setProblem(null);
    setAnswer(null);
    try {
      setAnswer(await checkDelivery(wanted));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The delivery date could not be checked. Please try again.");
    } finally {
      setIsChecking(false);
    }
  };

  useEffect(() => {
    const known = readChosenPincode() || home;
    if (!isPincode(known)) return;
    setPincode(known);
    void check(known);
  }, [home]);

  const choose = (wanted: string) => {
    if (wanted === OTHER) {
      setIsTyping(true);
      setPincode("");
      setAnswer(null);
      setProblem(null);
      return;
    }
    setIsTyping(false);
    setPincode(wanted);
    // Going back to the first address means following it again, also when it is edited later.
    saveChosenPincode(wanted === home ? "" : wanted);
    void check(wanted);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!isPincode(pincode)) return setProblem("Enter a 6-digit pincode.");
    saveChosenPincode(pincode);
    void check(pincode);
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border/60 bg-card/30 p-4">
      <label htmlFor={places.length > 0 ? `${id}-place` : `${id}-pincode`} className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Truck className="h-5 w-5 text-accent" /> When will it arrive?
      </label>
      {places.length > 0 && (
        <div className="relative">
          <MapPin aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-accent" />
          <select id={`${id}-place`} value={showsField ? OTHER : pincode || home} onChange={(event) => choose(event.target.value)} className={`${FIELD} w-full cursor-pointer appearance-none pl-10 pr-10`}>
            {[...new Map(places.map((place) => [place.pincode, place])).values()].map((place) => (
              <option key={place.pincode} value={place.pincode}>{[place.pincode, place.city].filter(Boolean).join(", ")}</option>
            ))}
            <option value={OTHER}>Another pincode</option>
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        </div>
      )}
      {showsField && (
        <div className="flex gap-2">
          <input
            id={`${id}-pincode`}
            aria-label="Pincode"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={PINCODE_LENGTH}
            placeholder="Your pincode"
            value={pincode}
            onChange={(event) => { setIsTyping(true); setPincode(event.target.value.replace(/\D/g, "")); }}
            className={FIELD}
          />
          <button type="submit" disabled={isChecking} className="inline-flex min-h-11 min-w-24 cursor-pointer items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-black transition hover:brightness-105 disabled:opacity-60">
            {isChecking ? <Loader2 aria-label="Checking" className="h-5 w-5 animate-spin" /> : "Check"}
          </button>
        </div>
      )}
      <p aria-live="polite" className={answer?.isAvailable ? "text-sm font-semibold text-emerald-600 dark:text-emerald-400" : problem ? "text-sm text-rose-500" : "text-sm text-foreground"}>
        {isChecking && !showsField ? "Checking the delivery day…" : answer?.text ?? problem}
      </p>
    </form>
  );
}
