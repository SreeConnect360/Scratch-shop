import { AnimatePresence, motion } from "framer-motion";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "@/components/icons";
import { PRIMARY, SECONDARY } from "@/components/account/styles";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { getSizedImage } from "@/lib/image-size";
import { easings, seconds } from "@/lib/motion";
import type { Department, SizeRow, Wear } from "@/lib/size-chart";
import { adviseSize, AVERAGE_BODY, type Body } from "@/lib/size-fit";
import { cn } from "@/lib/utils";
import { ChartTab } from "./ChartTab";
import { MeasureStep, type Units } from "./MeasureStep";
import { PreferenceStep } from "./PreferenceStep";
import { ResultStep } from "./ResultStep";
import { ShapeStep } from "./ShapeStep";

export type AdvisorTab = "find" | "chart";

export interface AdvisedPiece {
  name: string;
  house?: string;
  price: string;
  image?: string;
}

interface SizeAdvisorProps {
  piece: AdvisedPiece;
  chart: SizeRow[];
  wear: Wear;
  department: Department;
  profile: Body | null;
  startTab: AdvisorTab;
  isSoldOut: (size: string) => boolean;
  onProfile: (body: Body) => void;
  onSelect: (size: string) => void;
  onAdd: (size: string) => void;
  onClose: () => void;
}

const QUESTIONS = 3;
const RESULT = QUESTIONS;
const PHOTO_WIDTH = 800;
const THUMB_WIDTH = 160;
const TABS: { id: AdvisorTab; label: string }[] = [{ id: "find", label: "Find my size" }, { id: "chart", label: "Size chart" }];
const WINDOW = "max-md:top-auto max-md:bottom-0 max-md:h-[94dvh] max-md:translate-y-0 max-md:rounded-t-3xl md:h-[min(48rem,92dvh)] md:max-w-4xl md:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] md:rounded-3xl max-w-none grid-cols-[minmax(0,1fr)] gap-0 overflow-hidden border-foreground/15 p-0";

export function SizeAdvisor({ piece, chart, wear, department, profile, startTab, isSoldOut, onProfile, onSelect, onAdd, onClose }: SizeAdvisorProps) {
  const [tab, setTab] = useState<AdvisorTab>(startTab);
  const [step, setStep] = useState(profile ? RESULT : 0);
  const [body, setBody] = useState<Body>(profile ?? AVERAGE_BODY[department]);
  const [units, setUnits] = useState<Units>({ height: "cm", weight: "kg" });
  const [viewed, setViewed] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const advice = adviseSize(chart, wear, body);
  if (!advice) return null;
  const size = viewed ?? advice.best.size;
  const isResult = step === RESULT;
  const isChart = tab === "chart";

  const change = (part: Partial<Body>) => {
    setBody((current) => ({ ...current, ...part }));
    setViewed(null);
  };
  const goTo = (next: number) => {
    if (next === RESULT) onProfile(body);
    setStep(next);
    scroller.current?.scrollTo({ top: 0 });
  };
  const view = (next: string) => {
    setViewed(next);
    if (!isChart && !isResult) return;
    setTab("find");
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className={WINDOW}>
        <aside className="hidden min-h-0 flex-col border-r border-foreground/10 bg-surface md:flex">
          {piece.image && <img src={getSizedImage(piece.image, PHOTO_WIDTH)} alt="" className="min-h-0 w-full flex-1 object-cover object-top" />}
          <div className="space-y-3 p-5">
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-accent-rose">{piece.house || "ReeVibes"}</p>
                <p className="mt-0.5 truncate font-serif text-lg">{piece.name}</p>
              </div>
              <p className="shrink-0 text-lg">{piece.price}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {chart.map((row) => (
                <button
                  key={row.size}
                  type="button"
                  disabled={!isResult}
                  aria-label={`Size ${row.size}${isSoldOut(row.size) ? ", sold out" : ""}`}
                  aria-pressed={row.size === size}
                  onClick={() => view(row.size)}
                  className={cn("flex h-11 min-w-11 items-center justify-center rounded-xl border px-2 text-sm font-bold transition-colors enabled:cursor-pointer enabled:hover:border-accent", row.size === size ? "border-accent bg-accent text-black" : "border-foreground/15 text-muted-foreground", isSoldOut(row.size) && "line-through")}
                >
                  {row.size}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-col">
          <header className="px-5 pt-4 sm:px-6">
            <div className="flex items-center gap-3 pr-10">
              {piece.image && <img src={getSizedImage(piece.image, THUMB_WIDTH)} alt="" className="h-12 w-10 shrink-0 rounded-lg object-cover object-top md:hidden" />}
              <div className="min-w-0">
                <DialogTitle className="text-[13px] font-bold uppercase tracking-widest">Size advisor</DialogTitle>
                <DialogDescription className="mt-1 truncate text-sm md:sr-only">{piece.name}</DialogDescription>
              </div>
            </div>
            <div role="tablist" aria-label="Size advisor" className="mt-2 flex gap-6 border-b border-foreground/10">
              {TABS.map(({ id, label }) => (
                <button key={id} type="button" role="tab" id={`size-tab-${id}`} aria-selected={tab === id} aria-controls="size-panel" onClick={() => setTab(id)} className={cn("relative min-h-11 cursor-pointer text-sm transition-colors", tab === id ? "font-bold" : "text-muted-foreground hover:text-foreground")}>
                  {label}
                  {tab === id && <motion.span layoutId="size-tab-line" className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-accent" />}
                </button>
              ))}
            </div>
          </header>

          <div ref={scroller} role="tabpanel" id="size-panel" aria-labelledby={`size-tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            {!isChart && !isResult && (
              <div className="mb-4" role="img" aria-label={`Step ${step + 1} of ${QUESTIONS}`}>
                <div className="flex gap-1.5">
                  {Array.from({ length: QUESTIONS }, (_, index) => (
                    <span key={index} className="h-1 flex-1 overflow-hidden rounded-full bg-foreground/10">
                      <motion.span initial={false} animate={{ scaleX: index <= step ? 1 : 0 }} transition={{ duration: seconds("slow"), ease: easings.settle }} className="block h-full origin-left bg-accent" />
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Step {step + 1} of {QUESTIONS}</p>
              </div>
            )}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={isChart ? "chart" : step} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0, transition: { duration: seconds("base"), ease: easings.settle } }} exit={{ opacity: 0, x: -10, transition: { duration: seconds("instant"), ease: easings.exit } }}>
                {isChart ? <ChartTab chart={chart} wear={wear} yourSize={isResult || profile ? advice.best.size : undefined} />
                  : step === 0 ? <MeasureStep body={body} wear={wear} units={units} estimate={advice.best.size} onChange={change} onUnits={(part) => setUnits((current) => ({ ...current, ...part }))} />
                  : step === 1 ? <ShapeStep body={body} wear={wear} onChange={change} />
                  : step === 2 ? <PreferenceStep value={body.preference} wear={wear} onChange={(preference) => change({ preference })} />
                  : <ResultStep advice={advice} viewed={size} isSoldOut={isSoldOut} onView={setViewed} />}
              </motion.div>
            </AnimatePresence>
          </div>

          {!isChart && (
            <footer className="border-t border-foreground/10 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
              {isResult ? (
                <>
                  <button type="button" disabled={isSoldOut(size)} onClick={() => onAdd(size)} className={`${PRIMARY} w-full`}>{isSoldOut(size) ? `${size} is sold out` : `Add ${size} to bag`}</button>
                  <div className="mt-1 flex justify-center gap-6 text-sm">
                    <button type="button" disabled={isSoldOut(size)} onClick={() => onSelect(size)} className="min-h-11 cursor-pointer text-muted-foreground transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-40">Only select {size}</button>
                    <button type="button" onClick={() => goTo(0)} className="min-h-11 cursor-pointer text-muted-foreground transition-colors hover:text-foreground">Change my details</button>
                  </div>
                </>
              ) : (
                <div className="flex gap-3">
                  {step > 0 && <button type="button" aria-label="Back" onClick={() => goTo(step - 1)} className={`${SECONDARY} w-12 shrink-0 px-0`}><ArrowLeft className="h-4 w-4" /></button>}
                  <button type="button" onClick={() => goTo(step + 1)} className={`${PRIMARY} flex-1`}>{step === QUESTIONS - 1 ? "See my size" : "Continue"} <ArrowRight className="h-4 w-4" /></button>
                </div>
              )}
            </footer>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
