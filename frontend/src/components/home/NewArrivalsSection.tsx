import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { Product } from "@/lib/data";
import { getProductPricing } from "@/lib/product-pricing";
import { getProductSlug } from "@/lib/slug";
import { FocalImage } from "./FocalImage";
import { Rail } from "./Rail";
import { RailProduct } from "./RailProduct";

/** The latest piece gets a large opening frame; the rest follow it in one line. */
export function NewArrivalsSection({ title, products }: { title: string; products: Product[] }) {
  const [lead, ...others] = products;
  return (
    <Rail eyebrow="Fresh in store" title={title} action={{ label: "View all", href: "/new-arrivals" }}>
      <Link
        to="/product/$productId"
        params={{ productId: getProductSlug(lead) }}
        className="group relative block w-[80vw] max-w-[420px] shrink-0 snap-start overflow-hidden rounded-3xl bg-zinc-950 lg:w-[460px] lg:max-w-none"
      >
        <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
          <FocalImage src={lead.image} alt={lead.name} framing={{ focalY: 25 }} />
        </span>
        <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
        <span className="absolute inset-x-0 bottom-0 block p-6 text-white">
          <span className="block text-sm text-gold-soft">{lead.house}</span>
          <span className="mt-1 block text-balance font-serif text-3xl leading-tight">{lead.name}</span>
          <span className="mt-3 flex items-center gap-3 text-base tabular-nums">
            {getProductPricing(lead).price}
            <span className="flex items-center gap-1.5 text-sm text-gold-soft">
              See the piece <ArrowRight size={15} aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1" />
            </span>
          </span>
        </span>
      </Link>
      {others.map((product) => (
        <RailProduct key={product.id} product={product} />
      ))}
    </Rail>
  );
}
