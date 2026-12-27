import { AnimatePresence, motion } from "framer-motion";
import { easings, seconds, springs } from "@/lib/motion";
import { ProductCard } from "@/components/public/ProductCard";
import type { Product } from "@/lib/data";
import { usePortal } from "@/lib/portal-state";

/** Cards already on screen glide to their new place when a filter or sort changes. */
export function ProductGrid({ products }: { products: Product[] }) {
  const { state, toggleShopWishlist, addToShopCart } = usePortal();
  const wishlist = state.shopWishlist[state.user?.id || ""];

  return (
    <ul className="motion-stagger grid grid-cols-3 items-start gap-x-2 gap-y-3 sm:gap-x-4 sm:gap-y-8 lg:grid-cols-4 xl:grid-cols-5">
      <AnimatePresence mode="popLayout" initial={false}>
        {products.map((product) => (
          <motion.li
            key={product.id}
            layout="position"
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: seconds("fast"), ease: easings.exit } }}
            transition={springs.smooth}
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
