import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Bell, X } from "@/components/icons";
import { getPushStatus, turnOnPush } from "@/lib/browser-push";
import { isInApp } from "@/lib/native-app";

const ASKED_KEY = "reevibes_push_asked";
const ASK_AGAIN_MS = 14 * 24 * 60 * 60 * 1000;
const WAIT_MS = 4000;

function wasAskedLately(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(ASKED_KEY) ?? 0) < ASK_AGAIN_MS;
  } catch {
    return true;
  }
}

/** Browsers only deliver messages after the customer said yes, so signed-in customers are asked once in a while. */
export function PushInvite() {
  const [isShown, setIsShown] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (isInApp() || wasAskedLately()) return;
    const timer = setTimeout(() => {
      getPushStatus().then((status) => setIsShown(status === "off")).catch((error) => console.warn("Browser notifications could not be checked:", error));
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  const close = () => {
    setIsShown(false);
    try {
      localStorage.setItem(ASKED_KEY, String(Date.now()));
    } catch (error) {
      console.warn("The answer was not remembered:", error);
    }
  };
  const accept = async () => {
    setIsBusy(true);
    try {
      if ((await turnOnPush()) === "on") toast.success("You will hear about your orders and new pieces.");
    } catch (error) {
      console.error("Browser notifications could not be turned on:", error);
      toast.error("Notifications could not be turned on. You can try again from the bell.");
    } finally {
      setIsBusy(false);
      close();
    }
  };

  if (!isShown) return null;
  return (
    <aside aria-label="Notifications" className="motion-rise fixed inset-x-3 bottom-[calc(72px+env(safe-area-inset-bottom))] z-[90] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-border bg-background p-3 pl-4 shadow-2xl md:bottom-6 md:left-6 md:right-auto">
      <Bell aria-hidden="true" className="h-6 w-6 shrink-0 text-accent" />
      <p className="min-w-0 flex-1 text-sm leading-snug text-foreground">Hear about your orders, refunds and price drops.</p>
      <button type="button" disabled={isBusy} onClick={() => void accept()} className="min-h-11 shrink-0 cursor-pointer rounded-full bg-accent px-4 text-sm font-bold text-black disabled:opacity-60">Turn on</button>
      <button type="button" aria-label="Not now" onClick={close} className="flex h-11 w-9 shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
    </aside>
  );
}
