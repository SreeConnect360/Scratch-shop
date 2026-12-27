import { ArrowRight, ChevronLeft, ChevronRight } from "@/components/icons";
import { useEffect, useRef, useState, type TouchEvent } from "react";
import { ShopLink } from "@/components/shop/ShopLink";
import { hasPicture, isWithinSchedule, type Scheduled } from "@/lib/homepage-content";
import { cn } from "@/lib/utils";
import { FocalImage } from "./FocalImage";

export interface HeroSlide extends Scheduled {
  id?: string;
  title?: string;
  subtitle?: string;
  buttonText?: string;
  redirectUrl?: string;
  openIn?: string;
  /** "banner" makes the whole banner a link; otherwise only its button is one. */
  clickTarget?: string;
  desktopImage?: string;
  mobileImage?: string;
  videoUrl?: string;
  focalX?: number;
  focalY?: number;
  scale?: number;
}

const SWIPE_PX = 40;
/** The other photos wait until the first one has had the connection to itself. */
const LOAD_REST_AFTER_MS = 2000;
const ARROW =
  "absolute top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-black/35 text-white opacity-0 transition-[opacity,color,border-color] duration-300 hover:border-gold hover:text-gold-soft focus-visible:opacity-100 group-hover/hero:opacity-100 sm:flex";

/** Full-width banner that turns by itself, pauses under the mouse and can be swiped. */
export function HeroBanner({ banners }: { banners: HeroSlide[] | undefined }) {
  const slides = (banners ?? []).filter((banner) => hasPicture(banner) && isWithinSchedule(banner));
  const [position, setPosition] = useState(0);
  const [canLoadRest, setCanLoadRest] = useState(false);
  const touchX = useRef<number | null>(null);
  const count = slides.length;

  useEffect(() => {
    const timer = setTimeout(() => setCanLoadRest(true), LOAD_REST_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  if (count === 0) return null;
  const active = ((position % count) + count) % count;
  const move = (step: number) => {
    setCanLoadRest(true);
    setPosition((now) => now + step);
  };

  const endSwipe = (event: TouchEvent) => {
    const distance = touchX.current === null ? 0 : touchX.current - event.changedTouches[0].clientX;
    touchX.current = null;
    if (count > 1 && Math.abs(distance) > SWIPE_PX) move(distance > 0 ? 1 : -1);
  };

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured"
      onTouchStart={(event) => { touchX.current = event.touches[0].clientX; }}
      onTouchEnd={endSwipe}
      className="group/hero relative aspect-[4/5] max-h-[68svh] w-full touch-pan-y overflow-hidden bg-zinc-950 md:aspect-[21/9] md:max-h-[min(72svh,620px)]"
    >
      {slides.map((slide, index) => (
        <Slide key={slide.id || index} slide={slide} isActive={index === active} isFirst={index === 0} canLoad={index === active || canLoadRest} />
      ))}

      {count > 1 && (
        <>
          <button type="button" aria-label="Previous banner" onClick={() => move(-1)} className={cn(ARROW, "left-4")}>
            <ChevronLeft size={18} />
          </button>
          <button type="button" aria-label="Next banner" onClick={() => move(1)} className={cn(ARROW, "right-4")}>
            <ChevronRight size={18} />
          </button>
          <div className="absolute bottom-3 right-4 z-20 flex sm:bottom-6 sm:right-8">
            {slides.map((slide, index) => (
              <button
                key={slide.id || index}
                type="button"
                aria-label={`Show banner ${index + 1}`}
                aria-current={index === active}
                onClick={() => move(index - active)}
                className="flex h-9 min-w-6 cursor-pointer items-center justify-center px-1"
              >
                <span className={cn("block h-1.5 overflow-hidden rounded-full transition-[width,background-color] duration-500", index === active ? "w-9 bg-white/30" : "w-1.5 bg-white/55")}>
                  {index === active && <span key={position} onAnimationEnd={() => move(1)} className="hero-progress block h-full w-full rounded-full bg-gold" />}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

type SlideProps = { slide: HeroSlide; isActive: boolean; isFirst: boolean; canLoad: boolean };

function Slide({ slide, isActive, isFirst, canLoad }: SlideProps) {
  const [title, subtitle, buttonText] = [slide.title?.trim(), slide.subtitle?.trim(), slide.buttonText?.trim()];
  const hasCopy = Boolean(title || subtitle || buttonText);
  const isWholeLink = Boolean(slide.redirectUrl?.trim()) && (slide.clickTarget === "banner" || !buttonText);
  const target = slide.openIn === "newTab" ? "_blank" : undefined;
  const Title = isFirst ? "h1" : "h2";
  const button = buttonText && (
    <>
      {buttonText} <ArrowRight size={15} aria-hidden="true" />
    </>
  );

  return (
    <div inert={!isActive} className={cn("absolute inset-0 transition-opacity duration-700 ease-out", isActive ? "z-10 opacity-100" : "opacity-0")}>
      {canLoad && <SlidePicture slide={slide} isActive={isActive} isFirst={isFirst} />}
      {hasCopy && <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/10" />}
      {isWholeLink && <ShopLink href={slide.redirectUrl} target={target} aria-label={title || buttonText || "Open this banner"} className="absolute inset-0 z-10" />}
      {hasCopy && (
        <div className={cn("absolute inset-x-0 bottom-0 p-6 pb-14 sm:p-10 lg:p-14", isActive && "hero-copy")}>
          {subtitle && <p className="mb-3 text-xs uppercase tracking-[0.24em] text-gold-soft">{subtitle}</p>}
          {title && <Title className="max-w-2xl text-balance font-serif text-3xl leading-[1.05] text-white sm:text-5xl lg:text-6xl">{title}</Title>}
          {button && (isWholeLink ? (
            <span aria-hidden="true" className="gold-btn mt-6">{button}</span>
          ) : (
            <ShopLink href={slide.redirectUrl || "/categories"} target={target} className="gold-btn mt-6">{button}</ShopLink>
          ))}
        </div>
      )}
    </div>
  );
}

function SlidePicture({ slide, isActive, isFirst }: Omit<SlideProps, "canLoad">) {
  const wide = slide.desktopImage?.trim() || slide.mobileImage?.trim() || "";
  const phone = slide.mobileImage?.trim();
  const hasPhonePhoto = Boolean(phone && phone !== wide);
  if (slide.videoUrl?.trim()) {
    return <video src={slide.videoUrl} autoPlay loop muted playsInline className="absolute inset-0 h-full w-full object-cover" />;
  }
  return (
    <div className={cn("absolute inset-0", isActive && "hero-zoom")}>
      <FocalImage src={wide} framing={slide} isEager={isFirst} className={cn(hasPhonePhoto && "hidden md:block")} />
      {hasPhonePhoto && <FocalImage src={phone ?? ""} framing={slide} isEager={isFirst} className="md:hidden" />}
    </div>
  );
}
