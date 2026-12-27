import type { Product } from "@/lib/data";
import { Rail } from "./Rail";
import { RailProduct } from "./RailProduct";

/** Countdown-style line: every piece carries its place in the ranking. */
export function TrendingSection({ title, products }: { title: string; products: Product[] }) {
  return (
    <Rail eyebrow="Right now" title={title} action={{ label: "View all", href: "/trending" }}>
      {products.map((product, index) => (
        <RailProduct key={product.id} product={product} className="pl-9 w-[70vw] max-w-[296px] sm:w-[286px] sm:pl-12 lg:w-[312px]">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-1 z-0 font-serif text-7xl leading-none tracking-tighter text-transparent sm:text-8xl"
            style={{ WebkitTextStroke: "1.5px var(--accent)" }}
          >
            {index + 1}
          </span>
        </RailProduct>
      ))}
    </Rail>
  );
}
