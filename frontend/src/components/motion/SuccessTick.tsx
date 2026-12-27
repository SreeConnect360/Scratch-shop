import { cn } from "@/lib/utils";

/** The circle closes, then the tick is drawn, then one ring runs outwards. For finished things only. */
export function SuccessTick({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex", className)}>
      <span aria-hidden="true" className="motion-ripple absolute inset-0 rounded-full border-2 border-current" />
      <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-full w-full -rotate-90">
        <circle cx="24" cy="24" r="21" pathLength={1} className="motion-tick" />
        <path d="M15 24.5l6.5 6.5L34 18.5" pathLength={1} transform="rotate(90 24 24)" className="motion-tick" style={{ "--tick-delay": "320ms" } as React.CSSProperties} />
      </svg>
    </span>
  );
}
