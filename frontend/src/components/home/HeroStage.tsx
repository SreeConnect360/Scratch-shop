import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useRef, useState } from "react";
import { ease } from "@/components/motion/Reveal";
import { ShopLink } from "@/components/shop/ShopLink";
import type { Product } from "@/lib/data";
import { hasPicture, isWithinSchedule, type Scheduled } from "@/lib/homepage-content";
import { cn } from "@/lib/utils";
import { LookCard } from "./LookCard";
import { FocalImage } from "./FocalImage";
import { WholePhoto } from "./WholePhoto";

export interface HeroBanner extends Scheduled {
  id?: string;
  title?: string;
  subtitle?: string;
  buttonText?: string;
  redirectUrl?: string;
  openIn?: string;
  desktopImage?: string;
  mobileImage?: string;
  videoUrl?: string;
}

/** Scrolling this much of a screen brings in the next banner. */
const SCREENS_PER_BANNER = 0.6;

const getPhoto = (banner: HeroBanner) => banner.desktopImage || banner.mobileImage || "";

/** The opening scene stays in place while each scroll step lays the next banner over the last one. */
export function HeroStage({ banners, newest }: { banners: HeroBanner[] | undefined; newest?: Product }) {
  const slides = (banners ?? []).filter((banner) => hasPicture(banner) && isWithinSchedule(banner));
  const sceneRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: sceneRef, offset: ["start start", "end end"] });
  const position = useTransform(scrollYProgress, (value) => value * Math.max(0, slides.length - 1));
  const [active, setActive] = useState(0);
  useMotionValueEvent(position, "change", (value) => setActive(Math.round(value)));
  if (slides.length === 0) return null;
  const slide = slides[Math.min(active, slides.length - 1)];

  const goTo = (index: number) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const top = scene.getBoundingClientRect().top + window.scrollY;
    const step = (scene.offsetHeight - window.innerHeight) / Math.max(1, slides.length - 1);
    window.scrollTo({ top: top + step * index, behavior: "smooth" });
  };

  return (
    <div ref={sceneRef} className="relative" style={{ height: `calc(var(--hero-height) + ${(slides.length - 1) * SCREENS_PER_BANNER * 100}svh)` }}>
      <div className="sticky top-[var(--header-height)] flex h-[var(--hero-height)] flex-col overflow-hidden lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-10 lg:px-12 xl:gap-16 xl:px-20">
        {slides.map((banner, index) => (
          <Glow key={banner.id || index} photo={getPhoto(banner)} index={index} position={position} />
        ))}

        <div className="relative order-2 px-5 pt-4 text-center lg:order-none lg:p-0 lg:text-left">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={slide.id || active} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.18 }} className="lg:space-y-5">
              {slide.title && <RisingTitle text={slide.title} isFirst={active === 0} />}
              {slide.subtitle && <p className="mx-auto mt-1.5 max-w-[34ch] text-pretty text-sm text-muted-foreground lg:mx-0 lg:text-base">{slide.subtitle}</p>}
              {(slide.buttonText || slide.redirectUrl) && (
                <ShopLink href={slide.redirectUrl || "/categories"} target={slide.openIn === "newTab" ? "_blank" : undefined} className="gold-btn mt-3 lg:mt-2">
                  {slide.buttonText || "Shop now"} <ArrowRight size={16} aria-hidden="true" />
                </ShopLink>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="relative order-1 mx-auto mt-3 min-h-0 w-[calc(100%-2rem)] max-w-md flex-1 lg:order-none lg:mt-0 lg:aspect-[3/4] lg:h-[min(76svh,720px)] lg:w-auto lg:max-w-none lg:flex-none">
          {slides.map((banner, index) => (
            <Plate key={banner.id || index} banner={banner} index={index} position={position} />
          ))}
        </div>

        <div className="relative hidden flex-col items-end gap-8 lg:flex">
          {slides.length > 1 && <Steps slides={slides} active={active} onPick={goTo} />}
          {newest && (
            <div className="w-44 xl:w-52">
              <p className="mb-2 text-sm text-accent">Just in</p>
              <LookCard product={newest} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Words slide up from behind a hem, one after the other. */
function RisingTitle({ text, isFirst }: { text: string; isFirst: boolean }) {
  return (
    <h1 className="text-balance font-serif text-[1.75rem] leading-[1.08] tracking-tight sm:text-4xl lg:text-5xl xl:text-6xl">
      {text.split(" ").map((word, index) => (
        <span key={index} className="inline-block overflow-hidden pb-[0.12em] align-bottom">
          <motion.span
            initial={isFirst ? false : { y: "105%" }}
            animate={{ y: 0 }}
            transition={{ duration: 0.55, ease, delay: index * 0.05 }}
            className="inline-block"
          >
            {word}&nbsp;
          </motion.span>
        </span>
      ))}
    </h1>
  );
}

/** One banner photo: rises over the previous one, then settles back as the next arrives. */
function Plate({ banner, index, position }: { banner: HeroBanner; index: number; position: MotionValue<number> }) {
  const isStill = useReducedMotion();
  const y = useTransform(position, (value) => `${Math.min(1, Math.max(0, index - value)) * 132}%`);
  const settle = (value: number) => Math.min(1, Math.max(0, value - index));
  const scale = useTransform(position, (value) => 1 - settle(value) * 0.08);
  const rotate = useTransform(position, (value) => settle(value) * (index % 2 ? 3 : -3));
  const opacity = useTransform(position, (value) => (isStill ? Number(Math.round(value) === index) : 1 - Math.max(0, value - index - 1)));
  return (
    <motion.div style={isStill ? { opacity } : { y, scale, rotate, opacity }} className="absolute inset-0 overflow-hidden rounded-[1.75rem] shadow-[0_30px_70px_-30px_rgba(0,0,0,0.55)]">
      <ShopLink href={banner.redirectUrl || "/categories"} target={banner.openIn === "newTab" ? "_blank" : undefined} aria-label={banner.title || "Open this banner"} tabIndex={-1} className="absolute inset-0">
        {banner.videoUrl?.trim() ? (
          <video src={banner.videoUrl} autoPlay loop muted playsInline className="h-full w-full object-cover" />
        ) : (
          <>
            <WholePhoto src={getPhoto(banner)} alt={banner.title} isEager={index === 0} className={cn(banner.mobileImage && "hidden md:block")} />
            {banner.mobileImage && <WholePhoto src={banner.mobileImage} alt={banner.title} isEager={index === 0} className="md:hidden" />}
          </>
        )}
      </ShopLink>
    </motion.div>
  );
}

/** The photo's own colours washing over the stage behind it. */
function Glow({ photo, index, position }: { photo: string; index: number; position: MotionValue<number> }) {
  const opacity = useTransform(position, (value) => Math.max(0, 1 - Math.abs(value - index)) * 0.32);
  const x = useTransform(position, (value) => `${(index - value) * 18}%`);
  return (
    <motion.div aria-hidden="true" style={{ opacity, x }} className="stage-glow absolute -inset-24">
      <FocalImage src={photo} className="blur-3xl" isEager={index === 0} />
    </motion.div>
  );
}

function Steps({ slides, active, onPick }: { slides: HeroBanner[]; active: number; onPick: (index: number) => void }) {
  return (
    <ol className="flex flex-col items-end">
      {slides.map((slide, index) => (
        <li key={slide.id || index}>
          <button type="button" onClick={() => onPick(index)} aria-current={index === active} className="group flex min-h-10 cursor-pointer items-center gap-3 text-right text-sm">
            <span className={cn("max-w-[26ch] truncate transition-colors", index === active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground")}>{slide.title || `Banner ${index + 1}`}</span>
            <span className={cn("h-0.5 rounded-full transition-[width,background-color] duration-300", index === active ? "w-12 bg-gold" : "w-5 bg-foreground/25")} />
          </button>
        </li>
      ))}
    </ol>
  );
}
