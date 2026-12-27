import { Link } from "@tanstack/react-router";
import type { Product } from "@/lib/data";
import { getProductPricing } from "@/lib/product-pricing";
import { getProductSlug } from "@/lib/slug";

type Props = {
  product: Product;
  rank?: number;
};

/** Compact row: small photo, name and price. */
export function ProductLine({ product, rank }: Props) {
  const pricing = getProductPricing(product);
  return (
    <Link
      to="/product/$productId"
      params={{ productId: getProductSlug(product) }}
      className="group flex items-center gap-4 rounded-2xl p-2 transition-colors hover:bg-foreground/5"
    >
      {rank !== undefined && <span className="w-8 shrink-0 text-center font-serif text-3xl tabular-nums text-accent">{rank}</span>}
      <span className="h-24 w-[72px] shrink-0 overflow-hidden rounded-xl bg-zinc-950">
        <img src={product.image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-serif text-lg">{product.name}</span>
        <span className="block truncate text-sm text-muted-foreground">{product.house}</span>
        <span className="mt-1 flex items-baseline gap-2 text-sm tabular-nums">
          {pricing.price}
          {pricing.originalPrice && <s className="text-xs text-muted-foreground">{pricing.originalPrice}</s>}
        </span>
      </span>
    </Link>
  );
}
