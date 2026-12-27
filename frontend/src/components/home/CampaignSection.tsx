import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";
import { ShopLink } from "@/components/shop/ShopLink";
import type { Product } from "@/lib/data";
import { FocalImage } from "./FocalImage";
import { LookCard } from "./LookCard";

interface Campaign {
  image: string;
  heading?: string;
  ctaText?: string;
  redirectUrl?: string;
  focalX?: number;
  focalY?: number;
}

type Props = {
  campaign: Campaign;
  /** Pieces from the collection the campaign links to. */
  products: Product[];
};

const SHOWN = 4;

/** The photo starts as a narrow gap between two curtains and opens to full width. */
export function CampaignSection({ campaign, products }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const isStill = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.95", "start 0.2"] });
  const clipPath = useTransform(scrollYProgress, (value) => `inset(0 ${(1 - value) * 34}% 0 ${(1 - value) * 34}% round 24px)`);
  const y = useTransform(scrollYProgress, [0.4, 1], [40, 0]);
  const opacity = useTransform(scrollYProgress, [0.4, 0.9], [0, 1]);
  const pieces = products.slice(0, SHOWN);
  return (
    <div>
      <motion.div ref={ref} style={isStill ? undefined : { clipPath }} className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-zinc-950 sm:aspect-[16/9] lg:aspect-[2/1]">
        <ShopLink href={campaign.redirectUrl || "/categories"} className="absolute inset-0 block">
          <FocalImage src={campaign.image} fallbackSrc={products[0]?.image} framing={{ focalX: campaign.focalX, focalY: campaign.focalY }} />
          <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
          <motion.span style={isStill ? undefined : { y, opacity }} className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-9">
            <span className="max-w-[18ch] text-balance font-serif text-3xl leading-[1.05] tracking-tight text-white sm:text-5xl">{campaign.heading}</span>
            <span className="gold-btn">
              {campaign.ctaText || "Shop now"} <ArrowRight size={16} aria-hidden="true" />
            </span>
          </motion.span>
        </ShopLink>
      </motion.div>
      {pieces.length > 0 && (
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
          {pieces.map((product) => (
            <li key={product.id}>
              <LookCard product={product} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
