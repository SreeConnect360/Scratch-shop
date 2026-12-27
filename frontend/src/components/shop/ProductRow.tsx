import { ArrowRight } from "@/components/icons";
import { ProductCard } from "@/components/public/ProductCard";
import type { Product } from "@/lib/data";
import { usePortal } from "@/lib/portal-state";
import { CARD_WIDTHS, getSizedImage } from "@/lib/image-size";
import { cn } from "@/lib/utils";
import { ShopLink } from "./ShopLink";

type Props = {
  products: Product[];
  /** Closing tile. It fills whatever the last line of cards leaves empty. */
  viewAll?: { label: string; href: string; previews?: Product[] };
  getStockWarning?: (product: Product) => string | undefined;
};

const MEDIUM_COLUMNS = 3;
const MD_SPAN = ["md:hidden", "md:flex md:col-span-1", "md:flex md:col-span-2"];
const LG_SPAN = [
  "lg:hidden",
  "lg:flex lg:col-span-1",
  "lg:flex lg:col-span-2",
  "lg:flex lg:col-span-3",
  "lg:flex lg:col-span-4",
];
const FAN = [
  "-rotate-6 -translate-x-8 group-hover:-rotate-12 group-hover:-translate-x-14",
  "z-10 group-hover:-translate-y-2",
  "rotate-6 translate-x-8 group-hover:rotate-12 group-hover:translate-x-14",
];

const emptyCells = (count: number, columns: number) => (columns - (count % columns)) % columns;

/** One line of products: a swipeable rail on phones, a grid without gaps on larger screens. */
export function ProductRow({ products, viewAll, getStockWarning }: Props) {
  const { state, toggleShopWishlist, addToShopCart } = usePortal();
  const wishlist = state.shopWishlist[state.user?.id || ""];
  const largeColumns = products.length % 5 === 0 ? 5 : 4;

  return (
    <div
      className={cn(
        "no-scrollbar -mx-3 flex snap-x snap-mandatory scroll-px-3 gap-3 overflow-x-auto px-3 pb-4 pt-2 sm:-mx-5 sm:scroll-px-5 sm:px-5",
        "md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pb-0",
        largeColumns === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4",
      )}
    >
      {products.map((product) => (
        <div
          key={product.id}
          className="rise-in w-[36vw] max-w-[210px] shrink-0 snap-start md:w-auto md:max-w-none"
        >
          <ProductCard
            p={product}
            toggleShopWishlist={toggleShopWishlist}
            addToShopCart={addToShopCart}
            wishlist={wishlist}
            stockWarningText={getStockWarning?.(product)}
          />
        </div>
      ))}

      {viewAll && (
        <ShopLink
          href={viewAll.href}
          className={cn(
            "glass glass-edge group relative flex w-[36vw] max-w-[210px] shrink-0 snap-start flex-col items-center justify-center gap-7 overflow-hidden rounded-2xl p-3 md:rounded-3xl md:p-6 text-center md:w-auto md:max-w-none",
            MD_SPAN[emptyCells(products.length, MEDIUM_COLUMNS)],
            LG_SPAN[emptyCells(products.length, largeColumns)],
          )}
        >
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(200,169,106,0.16),transparent_65%)] transition-opacity duration-500 group-hover:opacity-60"
          />
          {viewAll.previews && viewAll.previews.length >= FAN.length && (
            <span aria-hidden="true" className="relative flex h-32 w-24 items-center justify-center">
              {viewAll.previews.slice(0, FAN.length).map((product, index) => (
                <img
                  key={product.id}
                  src={getSizedImage(product.image, CARD_WIDTHS[0])}
                  alt=""
                  loading="lazy"
                  className={cn(
                    "absolute h-28 w-[84px] rounded-xl border border-white/15 object-cover shadow-xl transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
                    FAN[index],
                  )}
                />
              ))}
            </span>
          )}
          <span className="relative flex items-center gap-2 font-serif text-base sm:text-lg">
            {viewAll.label}
            <ArrowRight className="h-4 w-4 text-accent transition-transform duration-300 group-hover:translate-x-1" />
          </span>
        </ShopLink>
      )}
    </div>
  );
}
