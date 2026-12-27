import { motion, useScroll, useSpring, useTransform } from "framer-motion";
import { useEffect, useRef, useState, type FocusEvent } from "react";
import { SectionHeading } from "@/components/shop/SectionHeading";
import type { Product } from "@/lib/data";
import { useWideScreen } from "@/hooks/use-wide-screen";
import { cn } from "@/lib/utils";
import { LookCard } from "./LookCard";

/** Fewer hidden pixels than this are not worth pinning the page for. */
const MIN_WALK = 240;

/** A runway: on wide screens scrolling down walks the looks sideways; on phones they are swiped. */
export function NewArrivalsSection({ title, products }: { title: string; products: Product[] }) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLUListElement>(null);
  const [distance, setDistance] = useState(0);
  const isWide = useWideScreen();
  const isWalking = isWide && distance > MIN_WALK;
  const { scrollYProgress } = useScroll({ target: sceneRef, offset: ["start start", "end end"] });
  const x = useSpring(useTransform(scrollYProgress, [0, 1], [0, -distance]), { stiffness: 140, damping: 30 });

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !isWide) return;
    const measure = () => setDistance(Math.max(0, track.scrollWidth - (track.parentElement?.clientWidth ?? 0)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [isWide, products.length]);

  /** Tabbing to a look that is off screen walks the page to it. */
  const showFocused = (event: FocusEvent<HTMLUListElement>) => {
    const scene = sceneRef.current;
    const card = event.target.closest("li");
    if (!isWalking || !scene || !card || !event.target.matches(":focus-visible")) return;
    if (trackRef.current?.parentElement) trackRef.current.parentElement.scrollLeft = 0;
    const top = scene.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + Math.min(distance, Math.max(0, card.offsetLeft - 80)) });
  };

  return (
    <div ref={sceneRef} style={isWalking ? { height: `calc(100svh + ${distance}px)` } : undefined}>
      <div className={cn(isWalking && "sticky top-[var(--header-height)] flex h-[calc(100svh-var(--header-height))] flex-col justify-center overflow-hidden")}>
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading title={title} action={{ label: "View all", href: "/new-arrivals" }} />
        </div>
        <div className={cn("no-scrollbar mt-5", isWalking ? "overflow-hidden" : "snap-x scroll-px-4 overflow-x-auto")}>
          <motion.ul
            ref={trackRef}
            onFocus={showFocused}
            style={isWalking ? { x } : undefined}
            className="flex w-max gap-3 px-4 sm:gap-5 sm:px-6 lg:gap-8 lg:px-[max(2rem,calc((100vw-80rem)/2+2rem))]"
          >
            {products.map((product, index) => (
              <li key={product.id} className={cn("w-[42vw] max-w-52 shrink-0 snap-start sm:w-52 lg:w-[min(21rem,calc((100svh-22rem)*0.75))] lg:max-w-none", index % 2 === 1 && "lg:pt-14")}>
                <LookCard product={product} />
              </li>
            ))}
          </motion.ul>
        </div>
      </div>
    </div>
  );
}
