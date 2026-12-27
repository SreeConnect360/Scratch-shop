import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { useRef } from "react";
import { SectionHeading } from "@/components/shop/SectionHeading";
import { ShopLink } from "@/components/shop/ShopLink";
import { getCategoryTilePath } from "@/lib/shop-links";
import { cn } from "@/lib/utils";
import { FocalImage } from "./FocalImage";

interface CategoryTile {
  id: string;
  name?: string;
  image?: string;
  redirectUrl?: string;
  focalX?: number;
  focalY?: number;
}

type Props = { title: string; tiles: CategoryTile[] };

/** Department doors that hang at different heights and level out as they come into view. */
export function CategorySection({ title, tiles }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center center"] });
  if (tiles.length === 0) return null;
  return (
    <div>
      <SectionHeading title={title} action={{ label: "All fashion", href: "/categories" }} />
      <div ref={ref} className={cn("mt-5 grid grid-cols-2 gap-3 sm:gap-5", tiles.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4")}>
        {tiles.map((tile, index) => (
          <Door key={tile.id} tile={tile} index={index} progress={scrollYProgress} />
        ))}
      </div>
    </div>
  );
}

function Door({ tile, index, progress }: { tile: CategoryTile; index: number; progress: MotionValue<number> }) {
  const isStill = useReducedMotion();
  const y = useTransform(progress, [0, 1], [40 + (index % 4) * 34, 0]);
  return (
    <motion.div style={isStill ? undefined : { y }}>
      <ShopLink href={getCategoryTilePath(tile.name, tile.redirectUrl)} className="group block">
        <span className="relative block aspect-[3/4] overflow-hidden rounded-2xl bg-surface">
          <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.04]">
            <FocalImage src={tile.image || ""} framing={{ focalX: tile.focalX, focalY: tile.focalY }} />
          </span>
        </span>
        <span className="mt-2.5 flex items-center justify-between font-serif text-lg leading-tight transition-colors group-hover:text-accent sm:text-2xl">
          {tile.name}
          <ArrowUpRight size={18} aria-hidden="true" className="shrink-0 text-accent transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </ShopLink>
    </motion.div>
  );
}
