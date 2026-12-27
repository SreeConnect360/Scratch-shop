import { ChevronLeft, ChevronRight } from "@/components/icons";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { SectionHeading } from "@/components/shop/SectionHeading";
import { cn, prefersReducedMotion } from "@/lib/utils";

type Props = {
  eyebrow?: string;
  title: string;
  action?: { label: string; href: string };
  children: ReactNode;
  className?: string;
};

const PAGE_FRACTION = 0.8;
const ARROW =
  "hidden h-11 w-11 items-center justify-center rounded-full border border-border-subtle transition-[color,border-color,opacity,transform] duration-200 hover:border-gold/60 hover:text-accent active:scale-95 disabled:opacity-30 md:flex cursor-pointer disabled:cursor-default";

type Edges = { canScroll: boolean; atStart: boolean; atEnd: boolean };

/** Reads how far a sideways line has moved, and moves it a page at a time. */
function useRail(children: ReactNode) {
  const trackRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const hasBrowsed = useRef(false);
  const [edges, setEdges] = useState<Edges>({ canScroll: false, atStart: true, atEnd: false });
  const markBrowsed = () => {
    hasBrowsed.current = true;
  };

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const hidden = track.scrollWidth - track.clientWidth;
    const visible = track.clientWidth / track.scrollWidth;
    const progress = hidden > 0 ? track.scrollLeft / hidden : 0;
    if (barRef.current) {
      barRef.current.style.transform = `translateX(${(progress * (1 - visible) * 100) / visible}%)`;
      barRef.current.style.width = `${visible * 100}%`;
    }
    const next = { canScroll: hidden > 4, atStart: track.scrollLeft <= 4, atEnd: track.scrollLeft >= hidden - 4 };
    setEdges((now) =>
      now.canScroll === next.canScroll && now.atStart === next.atStart && now.atEnd === next.atEnd ? now : next,
    );
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    // Products arriving late would otherwise push the first ones out of view.
    if (!hasBrowsed.current) track.scrollLeft = 0;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    Array.from(track.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [measure, children]);

  const scrollPage = (direction: -1 | 1) => {
    const track = trackRef.current;
    markBrowsed();
    track?.scrollBy({
      left: direction * track.clientWidth * PAGE_FRACTION,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  };

  return { trackRef, barRef, edges, measure, markBrowsed, scrollPage };
}

type RailState = ReturnType<typeof useRail>;

function Arrows({ label, rail: { edges, scrollPage } }: { label: string; rail: RailState }) {
  if (!edges.canScroll) return null;
  return (
    <div className="ml-auto flex shrink-0 gap-2">
      <button type="button" aria-label={`${label}: previous`} disabled={edges.atStart} onClick={() => scrollPage(-1)} className={ARROW}>
        <ChevronLeft size={18} />
      </button>
      <button type="button" aria-label={`${label}: next`} disabled={edges.atEnd} onClick={() => scrollPage(1)} className={ARROW}>
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

function Track({ rail: { trackRef, barRef, edges, measure, markBrowsed }, className, children }: { rail: RailState; className?: string; children: ReactNode }) {
  return (
    <>
      <div
        ref={trackRef}
        onScroll={measure}
        onPointerDown={markBrowsed}
        onWheel={markBrowsed}
        onFocus={markBrowsed}
        className={cn(
          "no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 py-1 sm:-mx-6 sm:scroll-px-6 sm:gap-5 sm:px-6 lg:mx-0 lg:scroll-px-0 lg:px-0",
          className,
        )}
      >
        {children}
      </div>
      <div aria-hidden="true" className={cn("h-0.5 overflow-hidden rounded-full bg-foreground/10", !edges.canScroll && "hidden")}>
        <span ref={barRef} className="block h-full w-1/3 rounded-full bg-gold" />
      </div>
    </>
  );
}

/** A titled line of cards that scrolls sideways, with arrows and a bar showing how far along it is. */
export function Rail({ eyebrow, title, action, children, className }: Props) {
  const rail = useRail(children);
  return (
    <div className="space-y-3 sm:space-y-5">
      <SectionHeading eyebrow={eyebrow} title={title} action={action} aside={<Arrows label={title} rail={rail} />} />
      <Track rail={rail} className={className}>{children}</Track>
    </div>
  );
}

/** The same line without a heading, for sections that already have one. */
export function RailTrack({ label, children }: { label: string; children: ReactNode }) {
  const rail = useRail(children);
  return (
    <div className="space-y-3">
      <Arrows label={label} rail={rail} />
      <Track rail={rail}>{children}</Track>
    </div>
  );
}
