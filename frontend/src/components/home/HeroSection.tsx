import { Link, useRouter } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState, type MouseEvent, type TouchEvent } from "react";
import type { Product } from "@/lib/data";
import { hasPicture, isWithinSchedule, type Scheduled } from "@/lib/homepage-content";
import { getProductPricing } from "@/lib/product-pricing";
import { toShopPath } from "@/lib/shop-links";
import { getProductSlug } from "@/lib/slug";
import { cn } from "@/lib/utils";
import { FocalImage } from "./FocalImage";
import { ServiceStrip } from "./ServiceStrip";

export interface HeroBanner extends Scheduled {
  id?: string;
  title?: string;
  subtitle?: string;
  buttonText?: string;
  redirectUrl?: string;
  openIn?: string;
  clickTarget?: string;
  desktopImage?: string;
  mobileImage?: string;
  videoUrl?: string;
  focalX?: number;
  focalY?: number;
  scale?: number;
}

type Props = {
  banners: HeroBanner[] | undefined;
  newest?: Product;
  second?: Product;
};

const SWIPE_DISTANCE = 40;
const ARROW =
  "absolute top-1/2 z-30 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition-[opacity,color] duration-200 hover:text-gold-soft focus-visible:opacity-100 group-hover:opacity-100 md:flex cursor-pointer";

/** Banner slideshow beside two pieces shoppers can buy straight away. */
export function HeroSection({ banners, newest, second }: Props) {
  const slides = (banners ?? []).filter((banner) => hasPicture(banner) && isWithinSchedule(banner));
  if (slides.length === 0) return null;
  const picks = [
    newest && { label: "Just in", product: newest },
    second && second.id !== newest?.id && { label: "Trending", product: second },
  ].filter((pick): pick is { label: string; product: Product } => Boolean(pick));

  return (
    <div className="mx-auto max-w-[1600px] space-y-3 px-3 pt-3 sm:space-y-4 sm:px-4 sm:pt-4">
      <div className={cn("grid gap-3 sm:gap-4", picks.length > 0 && "lg:grid-cols-[minmax(0,1fr)_clamp(260px,24vw,360px)]")}>
        <Slideshow slides={slides} />
        {picks.length > 0 && (
          <div className={cn("grid gap-3 sm:gap-4 lg:grid-cols-1", picks.length > 1 && "grid-cols-2 lg:grid-rows-2")}>
            {picks.map((pick) => (
              <PickTile key={pick.label} {...pick} />
            ))}
          </div>
        )}
      </div>
      <ServiceStrip />
    </div>
  );
}

function Slideshow({ slides }: { slides: HeroBanner[] }) {
  const router = useRouter();
  const [position, setPosition] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStart = useRef<number | null>(null);
  const hasSwiped = useRef(false);
  const index = position % slides.length;
  const slide = slides[index];
  const title = slide.title?.trim();
  const subtitle = slide.subtitle?.trim();
  const buttonText = slide.buttonText?.trim();
  const hasCopy = Boolean(title || subtitle || buttonText);
  const opensOnClick = Boolean(slide.redirectUrl?.trim()) && (slide.clickTarget === "banner" || !buttonText);

  const go = (step: number) => setPosition((now) => (now + step + slides.length) % slides.length);

  const open = () => {
    if (!slide.redirectUrl) return;
    const url = toShopPath(slide.redirectUrl);
    if (slide.openIn === "newTab") window.open(url, "_blank", "noopener,noreferrer");
    else if (/^\/(?!\/)/.test(url)) router.history.push(url);
    else window.location.href = url;
  };

  const handleClick = (event: MouseEvent) => {
    if (hasSwiped.current || !opensOnClick || (event.target as HTMLElement).closest("button")) return;
    open();
  };
  const handleTouchStart = (event: TouchEvent) => {
    touchStart.current = event.touches[0].clientX;
    hasSwiped.current = false;
  };
  const handleTouchEnd = (event: TouchEvent) => {
    const distance = (touchStart.current ?? 0) - event.changedTouches[0].clientX;
    if (Math.abs(distance) < SWIPE_DISTANCE || slides.length < 2) return;
    hasSwiped.current = true;
    go(distance > 0 ? 1 : -1);
  };

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured stories"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onClick={handleClick}
      className={cn(
        "group relative h-[min(62svh,520px)] overflow-hidden rounded-3xl bg-zinc-950 lg:h-[min(74svh,640px)]",
        opensOnClick && "cursor-pointer",
      )}
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={slide.id || index}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="absolute inset-0"
        >
          {slide.videoUrl?.trim() ? (
            <video src={slide.videoUrl} autoPlay loop muted playsInline className="h-full w-full object-cover" />
          ) : (
            <>
              <FocalImage src={slide.desktopImage || slide.mobileImage || ""} alt={title || "Featured story"} framing={slide} isEager={index === 0} className={cn(slide.mobileImage && "hidden md:block")} />
              {slide.mobileImage && <FocalImage src={slide.mobileImage} alt={title || "Featured story"} framing={slide} isEager={index === 0} className="md:hidden" />}
            </>
          )}
          {hasCopy && <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />}
          {hasCopy && (
            <div className="absolute inset-x-0 bottom-0 z-20 p-6 pb-14 sm:p-10 sm:pb-14 lg:p-12">
              {subtitle && <p className="mb-2 text-sm text-gold-soft">{subtitle}</p>}
              {title && (
                <h1 className="max-w-2xl text-balance font-serif text-4xl leading-[1.02] tracking-tight text-white sm:text-6xl xl:text-7xl">
                  {title}
                </h1>
              )}
              {buttonText && (
                <button type="button" onClick={open} className="gold-btn mt-6 cursor-pointer">
                  {buttonText} <ArrowRight size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {slides.length > 1 && (
        <>
          <button type="button" aria-label="Previous banner" onClick={() => go(-1)} className={cn(ARROW, "left-4")}>
            <ChevronLeft size={18} />
          </button>
          <button type="button" aria-label="Next banner" onClick={() => go(1)} className={cn(ARROW, "right-4")}>
            <ChevronRight size={18} />
          </button>
          <div className="absolute bottom-4 right-6 z-30 flex items-center gap-1 sm:right-9">
            {slides.map((other, dot) => (
              <button
                key={other.id || dot}
                type="button"
                aria-label={`Show banner ${dot + 1}`}
                aria-current={dot === index}
                onClick={() => setPosition(dot)}
                className="flex h-8 min-w-6 cursor-pointer items-center justify-center"
              >
                <span className={cn("block h-1.5 overflow-hidden rounded-full", dot === index ? "w-10 bg-white/30" : "w-1.5 bg-white/60")}>
                  {dot === index && (
                    <span
                      onAnimationEnd={() => go(1)}
                      className="block h-full w-full origin-left rounded-full bg-gold motion-reduce:!animate-none"
                      style={{ animation: "hero-progress 6000ms linear forwards", animationPlayState: isPaused ? "paused" : "running" }}
                    />
                  )}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function PickTile({ label, product }: { label: string; product: Product }) {
  return (
    <Link
      to="/product/$productId"
      params={{ productId: getProductSlug(product) }}
      className="group relative block min-h-[200px] overflow-hidden rounded-3xl bg-zinc-950 sm:min-h-[260px] lg:min-h-0"
    >
      <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
        <FocalImage src={product.image} alt={product.name} framing={{ focalY: 25 }} />
      </span>
      <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
      <span className="absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1 text-xs text-gold-soft sm:left-4 sm:top-4">{label}</span>
      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 text-white sm:p-4">
        <span className="min-w-0">
          <span className="block truncate font-serif text-base sm:text-lg">{product.name}</span>
          <span className="block text-sm tabular-nums text-gold-soft">{getProductPricing(product).price}</span>
        </span>
        <ArrowUpRight size={18} aria-hidden="true" className="mb-1 shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
