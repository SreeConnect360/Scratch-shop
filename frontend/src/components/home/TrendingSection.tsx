import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { ProductCard } from "@/components/public/ProductCard";
import { SectionHeading } from "@/components/shop/SectionHeading";
import type { Product } from "@/lib/data";
import { usePortal } from "@/lib/portal-state";

/** Neighbouring columns drift past each other as the page moves. */
export function TrendingSection({ title, products }: { title: string; products: Product[] }) {
  const { state, toggleShopWishlist, addToShopCart } = usePortal();
  const ref = useRef<HTMLUListElement>(null);
  const isStill = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const drift = useTransform(scrollYProgress, [0, 1], [56, -24]);
  return (
    <div>
      <SectionHeading title={title} action={{ label: "View all", href: "/trending" }} />
      <ul ref={ref} className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {products.map((product, index) => (
          <motion.li key={product.id} style={isStill || index % 2 === 0 ? undefined : { y: drift }}>
            <ProductCard p={product} toggleShopWishlist={toggleShopWishlist} addToShopCart={addToShopCart} wishlist={state.shopWishlist[state.user?.id || ""]} />
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
