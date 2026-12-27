import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import type { CategoryCount } from "@/lib/homepage-content";

const COPIES = 4;

/** Every category that has products, in large letters that travel sideways with the scroll. */
export function CategoryRibbon({ categories }: { categories: CategoryCount[] }) {
  const ref = useRef<HTMLElement>(null);
  const isStill = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const x = useTransform(scrollYProgress, [0, 1], ["0%", "-34%"]);
  if (categories.length === 0) return null;
  return (
    <nav ref={ref} aria-label="Product categories" className="no-scrollbar relative overflow-x-auto overflow-y-hidden border-y border-border-subtle bg-background/70 py-3 sm:py-5">
      <motion.div style={isStill ? undefined : { x }} className="flex w-max items-center">
        {Array.from({ length: COPIES }, (_, copy) => (
          <ul key={copy} aria-hidden={copy > 0} className="flex items-center">
            {categories.map(({ name, count }) => (
              <li key={name} className="flex items-center">
                <Link
                  to="/categories"
                  search={{ category: name }}
                  tabIndex={copy > 0 ? -1 : undefined}
                  className="group flex items-start gap-1.5 px-4 font-serif text-3xl leading-tight tracking-tight transition-colors hover:text-accent sm:px-7 sm:text-5xl"
                >
                  {name}
                  <span className="mt-1 text-xs tabular-nums text-accent">{count}</span>
                </Link>
                <span aria-hidden="true" className="w-8 border-t-2 border-dashed border-gold/70 sm:w-14" />
              </li>
            ))}
          </ul>
        ))}
      </motion.div>
    </nav>
  );
}
