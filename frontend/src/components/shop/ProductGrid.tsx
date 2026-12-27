import { AnimatePresence, motion } from "framer-motion";
import { easings } from "@/lib/motion";
import { ProductCard } from "@/components/public/ProductCard";
import type { Product } from "@/lib/data";
import { usePortal } from "@/lib/portal-state";

/** Cards already on screen glide to their new place when a filter or sort changes. */
export function ProductGrid({ products }: { products: Product[] }) {
  const { state, toggleShopWishlist, addToShopCart } = usePortal();
  const wishlist = state.shopWishlist[state.user?.id || ""];

  return (
    <ul className="grid grid-cols-2 items-start gap-x-3 gap-y-6 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      <AnimatePresence mode="popLayout" initial={false}>
        {products.map((product) => (
          <motion.li
            key={product.id}
            layout="position"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.35, ease: easings.settle }}
          >
            <ProductCard
              p={product}
              toggleShopWishlist={toggleShopWishlist}
              addToShopCart={addToShopCart}
              wishlist={wishlist}
            />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
