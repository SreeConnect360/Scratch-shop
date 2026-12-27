import type { ReactNode } from "react";
import { ProductCard } from "@/components/public/ProductCard";
import type { Product } from "@/lib/data";
import { usePortal } from "@/lib/portal-state";
import { cn } from "@/lib/utils";

type Props = {
  product: Product;
  stockWarning?: string;
  className?: string;
  children?: ReactNode;
};

/** A product card sized for a sideways line. */
export function RailProduct({ product, stockWarning, className, children }: Props) {
  const { state, toggleShopWishlist, addToShopCart } = usePortal();
  return (
    <div className={cn("relative w-[36vw] max-w-[210px] shrink-0 snap-start sm:w-[210px] lg:w-[264px] lg:max-w-none", className)}>
      {children}
      <ProductCard
        p={product}
        toggleShopWishlist={toggleShopWishlist}
        addToShopCart={addToShopCart}
        wishlist={state.shopWishlist[state.user?.id || ""]}
        stockWarningText={stockWarning}
      />
    </div>
  );
}
