import { useEffect, type CSSProperties } from "react";
import { SuccessTick } from "@/components/motion/SuccessTick";

interface OrderPlacedProps {
  orderId: string;
  onOpenOrder: () => void;
  onKeepShopping: () => void;
}

const PIECES = 36;
const COLORS = ["#d4af37", "#f5e6b8", "#34d399", "#fb7185", "#60a5fa", "#ffffff"];
const BUZZ = [18, 60, 30];

/** The same scatter every time, so the server and the browser never draw it differently. */
const pieces = Array.from({ length: PIECES }, (_, index) => {
  const turn = index * 2.399963;
  const reach = 9 + ((index * 7) % 13) * 2.1;
  return {
    "--x": `${(Math.cos(turn) * reach).toFixed(1)}rem`,
    "--y": `${(Math.sin(turn) * reach - 7).toFixed(1)}rem`,
    "--spin": `${(index % 2 ? 1 : -1) * (240 + index * 17)}deg`,
    "--wait": `${380 + (index % 6) * 35}ms`,
    background: COLORS[index % COLORS.length],
    borderRadius: index % 3 === 0 ? "50%" : "2px",
    height: index % 3 === 0 ? "0.5rem" : "0.8rem",
  } as CSSProperties;
});

/** The whole screen turns green, the tick is drawn and a little confetti flies once. */
export function OrderPlaced({ orderId, onOpenOrder, onKeepShopping }: OrderPlacedProps) {
  useEffect(() => {
    navigator.vibrate?.(BUZZ);
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="order-placed-title" className="order-placed fixed inset-0 z-[300] flex flex-col items-center justify-center overflow-hidden p-6 text-center text-white">
      <div className="relative">
        <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2">
          {pieces.map((style, index) => <span key={index} className="confetti absolute block w-1.5" style={style} />)}
        </span>
        <SuccessTick className="relative h-28 w-28 text-white sm:h-32 sm:w-32" />
      </div>
      <h1 id="order-placed-title" className="motion-rise mt-8 text-balance font-serif text-4xl font-bold sm:text-5xl" style={{ animationDelay: "420ms" }}>Order placed</h1>
      <p className="motion-rise mt-3 text-base text-white/85" style={{ animationDelay: "500ms" }}>Thank you. Your order number is <span className="font-mono font-semibold text-white">{orderId}</span>.</p>
      <div className="motion-rise mt-10 flex w-full max-w-sm flex-col gap-3" style={{ animationDelay: "580ms" }}>
        <button type="button" onClick={onOpenOrder} className="min-h-12 cursor-pointer rounded-full bg-white px-6 text-sm font-bold text-emerald-900 transition-[filter] hover:brightness-95">See your order</button>
        <button type="button" onClick={onKeepShopping} className="min-h-12 cursor-pointer rounded-full border border-white/40 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/10">Continue shopping</button>
      </div>
    </div>
  );
}
