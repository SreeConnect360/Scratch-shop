import { Link } from "@tanstack/react-router";
import type { Product } from "@/lib/data";
import { getProductPricing } from "@/lib/product-pricing";
import { getProductSlug } from "@/lib/slug";
import { cn } from "@/lib/utils";
import { FocalImage } from "./FocalImage";

/** Photo first: the whole garment, with its name and price underneath. */
export function LookCard({ product, note, className }: { product: Product; note?: string; className?: string }) {
  const { price, originalPrice } = getProductPricing(product);
  const secondPhoto = product.images?.find((image) => image && image !== product.image);
  return (
    <Link to="/product/$productId" params={{ productId: getProductSlug(product) }} className={cn("group block", className)}>
      <span className="relative block aspect-[3/4] overflow-hidden rounded-2xl bg-surface">
        <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.04]">
          <FocalImage src={product.image} alt={product.name} />
          {secondPhoto && <FocalImage src={secondPhoto} className="opacity-0 transition-opacity duration-500 group-hover:opacity-100" />}
        </span>
        {note && <span className="absolute left-2.5 top-2.5 rounded-full bg-background/90 px-2.5 py-1 text-xs">{note}</span>}
      </span>
      <span className="mt-2.5 block truncate text-sm font-semibold transition-colors group-hover:text-accent lg:text-base">{product.name}</span>
      <span className="flex items-baseline gap-2 text-sm tabular-nums">
        {price}
        {originalPrice && <s className="text-xs text-muted-foreground">{originalPrice}</s>}
      </span>
    </Link>
  );
}
