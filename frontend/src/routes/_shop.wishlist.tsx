import { PageSkeleton } from "@/components/shop/Skeletons";
import { createFileRoute, Link } from "@tanstack/react-router";
import { usePortal } from "@/lib/portal-state";
import { useMemo } from "react";
import { ArrowLeft, Heart } from "@/components/icons";
import { AnimatePresence, motion } from "framer-motion";
import { easings } from "@/lib/motion";
import { ProductCard } from "@/components/public/ProductCard";
import { EmptyState } from "@/components/shop/EmptyState";
import { SignInGate } from "@/components/shop/SignInGate";

export const Route = createFileRoute("/_shop/wishlist")({
  head: () => ({ meta: [{ title: "My wishlist — ReeVibes" }] }),
  component: ShopWishlistPage,
});

function ShopWishlistPage() {
  const { state, toggleShopWishlist, addToShopCart, isProductsLoading } = usePortal();
  const user = state.user;

  // Wishlist Items
  const wishlistIds = useMemo(() => {
    return user
      ? (state.shopWishlist?.[user.id] ||
         state.shopWishlist?.[user.id.toLowerCase()] ||
         state.shopWishlist?.[user.id.toUpperCase()] ||
         [])
      : [];
  }, [user, state.shopWishlist]);
  
  const allProducts = state.products || [];
  const wishlistItems = useMemo(() => {
    return wishlistIds
      .map(id => allProducts.find(p => String(p.id) === String(id)))
      .filter((p): p is typeof allProducts[number] => Boolean(p));
  }, [wishlistIds, allProducts]);

  if (!user) {
    return (
      <SignInGate
        icon={Heart}
        title="Keep the pieces you love"
        text="Sign in to save pieces to your wishlist and find them again on any device."
        benefits={["Saved to your account, not this browser", "Move a piece to your bag in one tap"]}
      />
    );
  }

  if (isProductsLoading && allProducts.length === 0) return <PageSkeleton />;

  if (wishlistItems.length === 0) {
    return (
      <EmptyState
        icon={Heart}
        title="Your wishlist is empty"
        text="Tap the heart on any piece and it will be waiting for you here."
      />
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-16 py-8 md:py-12 space-y-8 md:space-y-10 ">
      <div className="flex flex-wrap justify-between items-center gap-3 border-b border-white/10 pb-6">
        <div>
          <p className="editorial-eyebrow text-accent">My account</p>
          <h1 className="mt-2 font-serif text-2xl sm:text-3xl md:text-5xl">My wishlist</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {wishlistItems.length} {wishlistItems.length === 1 ? "piece" : "pieces"} saved
          </p>
        </div>
        <div className="flex gap-4">
          <Link to="/account" search={{ tab: "profile" } as any} className="flex items-center gap-2 text-xs uppercase tracking-widest font-bold text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-4 h-4" /> Account
          </Link>
          <div className="w-px h-4 bg-white/10" />
          <Link to="/" className="text-xs uppercase tracking-widest font-bold text-accent hover:underline">
            Continue shopping
          </Link>
        </div>
      </div>

      <ul className="grid grid-cols-2 items-start gap-3 sm:gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4">
        <AnimatePresence mode="popLayout">
          {wishlistItems.map((product, index) => (
            <motion.li
              key={product.id}
              layout
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.45, ease: easings.settle, delay: Math.min(index, 6) * 0.04 }}
            >
              <ProductCard
                p={product}
                toggleShopWishlist={toggleShopWishlist}
                addToShopCart={addToShopCart}
                wishlist={wishlistIds}
              />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}
