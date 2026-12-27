import { ArrowRight } from "@/components/icons";
import { useEffect, useState } from "react";
import { FadeUp } from "@/components/motion/Reveal";
import { ShopLink } from "@/components/shop/ShopLink";
import { hasPicture, isWithinSchedule, type Scheduled } from "@/lib/homepage-content";
import { cn, prefersReducedMotion } from "@/lib/utils";
import { FocalImage } from "./FocalImage";

interface Slide extends Scheduled {
  id?: string;
  title?: string;
  subtitle?: string;
  buttonText?: string;
  redirectUrl?: string;
  desktopImage?: string;
  mobileImage?: string;
  videoUrl?: string;
  focalX?: number;
  focalY?: number;
  scale?: number;
}

const SLIDE_MS = 5000;

/** Slides of an extra banner that are due to show now. */
export function getActiveSlides(banner: Slide & { banners?: Slide[] }): Slide[] {
  return (banner.banners ?? [banner]).filter((slide) => hasPicture(slide) && isWithinSchedule(slide));
}

/** Extra banner placed between sections; turns by itself when it has several slides. */
export function SubBanner({ slides }: { slides: Slide[] }) {
  const [position, setPosition] = useState(0);
  const count = slides.length;
  useEffect(() => {
    if (count < 2 || prefersReducedMotion()) return;
    const timer = setInterval(() => setPosition((now) => now + 1), SLIDE_MS);
    return () => clearInterval(timer);
  }, [count]);
  const index = position % count;
  const slide = slides[index];
  const image = slide.desktopImage || slide.mobileImage || "";

  return (
    <FadeUp className="relative overflow-hidden rounded-3xl bg-zinc-950">
      <ShopLink href={slide.redirectUrl} className="group relative block h-[240px] sm:h-[320px]">
        <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
          {slide.videoUrl?.trim() ? (
            <video src={slide.videoUrl} autoPlay loop muted playsInline className="h-full w-full object-cover" />
          ) : (
            <>
              <FocalImage src={image} framing={slide} className={cn(slide.mobileImage && "hidden md:block")} />
              {slide.mobileImage && <FocalImage src={slide.mobileImage} framing={slide} className="md:hidden" />}
            </>
          )}
        </span>
        <span className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/30 to-transparent" />
        <span className="absolute inset-0 flex max-w-xl flex-col justify-center gap-3 p-6 text-white sm:p-10">
          {slide.title && <span className="text-balance font-serif text-3xl leading-tight sm:text-5xl">{slide.title}</span>}
          {slide.subtitle && <span className="text-sm text-white/80">{slide.subtitle}</span>}
          <span className="flex items-center gap-2 text-gold-soft">
            {slide.buttonText || "Shop now"} <ArrowRight size={16} aria-hidden="true" />
          </span>
        </span>
      </ShopLink>
      {count > 1 && (
        <div className="absolute bottom-3 right-4 z-10 flex">
          {slides.map((other, dot) => (
            <button key={other.id || dot} type="button" aria-label={`Show slide ${dot + 1}`} aria-current={dot === index} onClick={() => setPosition(dot)} className="flex h-8 w-6 cursor-pointer items-center justify-center">
              <span className={cn("h-2 w-2 rounded-full transition-colors", dot === index ? "bg-gold" : "bg-white/50")} />
            </button>
          ))}
        </div>
      )}
    </FadeUp>
  );
}
