import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";
import { SectionHeading } from "@/components/shop/SectionHeading";
import type { Product } from "@/lib/data";
import { WholePhoto } from "./WholePhoto";

export interface StackedCollection {
  id: string;
  name: string;
  slug: string;
  cover: string;
  products: Product[];
}

const THUMBNAILS = 4;
/** Each card stops this much lower than the one before, so their top edges stay visible. */
const EDGE_REM = 0.75;

/** Collections laid on top of each other like folded clothes. */
export function CollectionStack({ title, collections }: { title: string; collections: StackedCollection[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  return (
    <div>
      <SectionHeading title={title} action={{ label: "See them all", href: "/collections" }} />
      <div ref={ref} className="mt-5 space-y-4">
        {collections.map((collection, index) => (
          <StackCard key={collection.id} collection={collection} index={index} count={collections.length} progress={scrollYProgress} />
        ))}
      </div>
    </div>
  );
}

type CardProps = { collection: StackedCollection; index: number; count: number; progress: MotionValue<number> };

function StackCard({ collection, index, count, progress }: CardProps) {
  const isStill = useReducedMotion();
  const scale = useTransform(progress, [index / count, 1], [1, 1 - (count - 1 - index) * 0.03]);
  const { name, slug, cover, products } = collection;
  return (
    <motion.article
      style={{ top: `calc(var(--header-height) + ${1 + index * EDGE_REM}rem)`, ...(isStill ? {} : { scale }) }}
      className="sticky grid origin-top overflow-hidden rounded-3xl border border-border-subtle bg-card shadow-[0_-18px_40px_-30px_rgba(0,0,0,0.6)] sm:h-[min(62svh,30rem)] sm:grid-cols-2"
    >
      <Link to="/categories" search={{ bucketId: slug }} tabIndex={-1} aria-hidden="true" className="relative block aspect-[16/10] sm:order-2 sm:aspect-auto">
        <WholePhoto src={cover} fallbackSrc={products[0]?.image} />
      </Link>
      <div className="flex flex-col justify-between gap-5 p-5 sm:p-8 lg:p-10">
        <div>
          <h3 className="text-balance font-serif text-2xl leading-[1.05] tracking-tight sm:text-4xl lg:text-5xl">{name}</h3>
          <p className="mt-2 text-sm text-muted-foreground">{products.length} {products.length === 1 ? "piece" : "pieces"}</p>
        </div>
        <ul className="flex gap-2 sm:gap-3">
          {products.slice(0, THUMBNAILS).map((product) => (
            <li key={product.id} className="w-1/4 max-w-24">
              <img src={product.image} alt={product.name} loading="lazy" className="aspect-[3/4] w-full rounded-lg object-cover" />
            </li>
          ))}
        </ul>
        <Link to="/categories" search={{ bucketId: slug }} className="outline-btn self-start">
          Shop this collection <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
    </motion.article>
  );
}
