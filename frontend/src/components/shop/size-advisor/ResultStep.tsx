import { motion } from "framer-motion";
import { seconds, easings, springs } from "@/lib/motion";
import type { Advice, AreaFit } from "@/lib/size-fit";
import { cn } from "@/lib/utils";
import { AREA_NAMES, LABEL } from "./parts";

const RADIUS = 54;
/** A size and a half off is the end of the line. */
const TRACK_SIZES = 1.5;

function MatchRing({ size, match }: { size: string; match: number }) {
  return (
    <div className="relative mx-auto h-28 w-28">
      <svg viewBox="0 0 120 120" aria-hidden="true" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={RADIUS} fill="none" strokeWidth="4" className="stroke-foreground/10" />
        <motion.circle cx="60" cy="60" r={RADIUS} fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-accent" initial={{ pathLength: 0 }} animate={{ pathLength: match / 100 }} transition={{ duration: seconds("grand") * 1.6, ease: easings.enter }} />
      </svg>
      <motion.span key={size} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={springs.bouncy} className="absolute inset-0 flex items-center justify-center text-4xl">{size}</motion.span>
    </div>
  );
}

function AreaRow({ fit: { area, ease, word } }: { fit: AreaFit }) {
  const place = 50 + (Math.max(-TRACK_SIZES, Math.min(TRACK_SIZES, ease)) / TRACK_SIZES) * 50;
  const isIdeal = word === "Ideal";
  return (
    <li className="grid grid-cols-[84px_1fr_76px] items-center gap-3 py-2 text-sm">
      <span className="text-muted-foreground">{AREA_NAMES[area]}</span>
      <span aria-hidden="true" className="relative h-px bg-foreground/20">
        <span className="absolute left-1/2 top-1/2 h-3 w-px -translate-y-1/2 bg-foreground/50" />
        <motion.span initial={{ left: "50%" }} animate={{ left: `${place}%` }} transition={springs.smooth} className={cn("absolute top-1/2 -ml-1.5 -mt-1.5 h-3 w-3 rounded-full", isIdeal ? "bg-accent" : "bg-foreground")} />
      </span>
      <span className="text-right font-bold">{word}</span>
    </li>
  );
}

interface ResultStepProps {
  advice: Advice;
  viewed: string;
  isSoldOut: (size: string) => boolean;
  onView: (size: string) => void;
}

export function ResultStep({ advice, viewed, isSoldOut, onView }: ResultStepProps) {
  const { best, fits, position, explanation } = advice;
  const shown = fits.find(({ size }) => size === viewed) ?? best;
  const isBest = shown.size === best.size;
  const column = 100 / fits.length;
  const you = Math.max(2, Math.min(98, (position + 0.5) * column));
  return (
    <div className="space-y-4">
      <div className="text-center" aria-live="polite">
        <p className={LABEL}>{isBest ? "Your size" : `If you choose ${shown.size}`}</p>
        <div className="mt-3"><MatchRing size={shown.size} match={shown.match} /></div>
        <p className="mt-3 text-sm font-bold uppercase tracking-widest">{shown.match}% fit match</p>
        <p className="mx-auto mt-1.5 max-w-xs text-sm text-muted-foreground">{isBest ? explanation : `We would choose ${best.size} for you, a ${best.match}% match.`}</p>
        {isSoldOut(shown.size) && <p className="mt-1.5 text-sm font-bold text-rose-500">{shown.size} is sold out right now.</p>}
      </div>

      <div>
        <div className="relative h-9" aria-hidden="true">
          <span className="absolute inset-x-0 bottom-2 h-px bg-foreground/20" />
          {fits.map(({ size }, index) => <span key={size} style={{ left: `${(index + 0.5) * column}%` }} className="absolute bottom-1 h-2.5 w-px bg-foreground/40" />)}
          <motion.span initial={{ left: "50%" }} animate={{ left: `${you}%` }} transition={springs.smooth} className="absolute bottom-0 flex w-10 -translate-x-1/2 flex-col items-center gap-0.5">
            <span className="text-[11px] font-bold text-accent-rose">You</span>
            <span className="h-4 w-4 rounded-full border-4 border-accent/30 bg-accent bg-clip-content" />
          </motion.span>
        </div>
        <div className="flex">
          {fits.map(({ size }) => (
            <button
              key={size}
              type="button"
              aria-pressed={size === shown.size}
              onClick={() => onView(size)}
              className={cn("min-h-11 min-w-0 flex-1 cursor-pointer rounded-xl text-sm transition-colors hover:bg-accent/10", size === shown.size ? "bg-accent/15 font-bold" : "text-muted-foreground", isSoldOut(size) && "line-through")}
            >
              {size}
            </button>
          ))}
        </div>
        <p className="mt-1 text-center text-xs text-muted-foreground">Tap a size to see how it would fit.</p>
      </div>

      <div className="border-t border-foreground/10 pt-3">
        <div aria-hidden="true" className="grid grid-cols-[84px_1fr_76px] gap-3 text-[11px] text-muted-foreground">
          <span />
          <span className="flex justify-between"><span>Small</span><span>Ideal</span><span>Big</span></span>
          <span />
        </div>
        <ul className="divide-y divide-foreground/10">{shown.areas.map((fit) => <AreaRow key={fit.area} fit={fit} />)}</ul>
      </div>
    </div>
  );
}
