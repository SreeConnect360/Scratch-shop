import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/public/ProductCard";
import { ShopLink } from "@/components/shop/ShopLink";
import type { Product } from "@/lib/data";
import { usePortal } from "@/lib/portal-state";
import { FocalImage } from "./FocalImage";

type Props = {
  title: string;
  href: string;
  cover: { image: string; focalX?: number; focalY?: number; scale?: number };
  products: Product[];
};

const SHOWN = 4;

/** The cover stays in place while its pieces scroll past beside it. */
export function CollectionSection({ title, href, cover, products }: Props) {
  const { state, toggleShopWishlist, addToShopCart } = usePortal();
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
      <ShopLink
        href={href}
        className="group relative block h-[300px] overflow-hidden rounded-3xl bg-zinc-950 sm:h-[380px] lg:sticky lg:top-24 lg:h-[min(76svh,620px)]"
      >
        <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
          <FocalImage src={cover.image} fallbackSrc={products[0]?.image} alt="" framing={cover} />
        </span>
        <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        <span className="absolute inset-x-0 bottom-0 block p-6 text-white sm:p-10">
          <span className="block text-balance font-serif text-4xl leading-none tracking-tight sm:text-6xl">{title}</span>
          <span className="mt-4 flex items-center gap-2 text-gold-soft">
            See the collection <ArrowRight size={16} aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1" />
          </span>
        </span>
      </ShopLink>
      <div className="grid grid-cols-2 content-start gap-3 sm:gap-5">
        {products.slice(0, SHOWN).map((product) => (
          <ProductCard
            key={product.id}
            p={product}
            toggleShopWishlist={toggleShopWishlist}
            addToShopCart={addToShopCart}
            wishlist={state.shopWishlist[state.user?.id || ""]}
          />
        ))}
      </div>
    </div>
  );
}
