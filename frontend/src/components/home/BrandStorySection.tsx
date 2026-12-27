import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";
import { ShopLink } from "@/components/shop/ShopLink";
import { FocalImage } from "./FocalImage";

interface BrandStory {
  title?: string;
  text?: string;
  image1?: string;
  image2?: string;
  buttonText?: string;
  linkText?: string;
  redirectUrl?: string;
  linkUrl?: string;
}

/** The store's own words, which light up one by one as they are read. */
export function BrandStorySection({ story }: { story: BrandStory }) {
  const ref = useRef<HTMLDivElement>(null);
  const isStill = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.65"] });
  const up = useTransform(scrollYProgress, [0, 1], [60, -30]);
  const down = useTransform(scrollYProgress, [0, 1], [-30, 40]);
  const words = (story.text ?? "").split(/\s+/).filter(Boolean);
  const buttonText = story.buttonText || story.linkText;
  return (
    <div ref={ref} className="grid grid-cols-[1fr_1fr] items-center gap-x-4 gap-y-7 lg:grid-cols-[minmax(0,15rem)_1fr_minmax(0,15rem)] lg:gap-14">
      {story.image1 && <Photo src={story.image1} y={isStill ? undefined : up} />}
      <div className="order-last col-span-2 text-center lg:order-none lg:col-span-1">
        {story.title?.trim() && <h2 className="text-balance font-serif text-2xl leading-tight tracking-tight sm:text-4xl">{story.title}</h2>}
        <p className="mt-4 text-pretty font-serif text-lg leading-relaxed sm:text-2xl">
          {words.map((word, index) => (
            <Word key={index} progress={scrollYProgress} start={index / words.length} span={1 / words.length} isStill={Boolean(isStill)}>
              {word}
            </Word>
          ))}
        </p>
        {buttonText && (
          <ShopLink href={story.redirectUrl || story.linkUrl || "/categories"} className="outline-btn mt-6">
            {buttonText} <ArrowRight size={15} aria-hidden="true" />
          </ShopLink>
        )}
      </div>
      {story.image2 && <Photo src={story.image2} y={isStill ? undefined : down} />}
    </div>
  );
}

function Photo({ src, y }: { src: string; y?: MotionValue<number> }) {
  return (
    <motion.div style={{ y }} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-surface">
      <FocalImage src={src} />
    </motion.div>
  );
}

type WordProps = { children: string; progress: MotionValue<number>; start: number; span: number; isStill: boolean };

function Word({ children, progress, start, span, isStill }: WordProps) {
  const opacity = useTransform(progress, [start, start + span], [0.28, 1]);
  return <motion.span style={isStill ? undefined : { opacity }}>{children} </motion.span>;
}
