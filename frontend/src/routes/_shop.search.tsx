import { isListed } from "@/lib/bag";
import { ProductGridSkeleton } from "@/components/shop/Skeletons";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { useState, useEffect, useMemo } from "react";
import { searchProducts } from "@/lib/shop-search";
import { usePortal } from "@/lib/portal-state";
import { ArrowRight } from "@/components/icons";
import { FadeUp } from "@/components/motion/Reveal";
import { ProductCard } from "@/components/public/ProductCard";

const searchParamsSchema = z.object({
  q: z.string().optional(),
});

export const Route = createFileRoute("/_shop/search")({
  validateSearch: (search) => searchParamsSchema.parse(search),
  head: (ctx: any) => {
    const q = ctx.match?.search?.q || "";
    return {
      meta: [{ title: q ? `Search: "${q}" — ReeVibes` : "Search Results — ReeVibes" }],
    };
  },
  component: SearchResultsPage,
});

const ENOUGH = 8;
const MOST_NEAR = 12;

function SearchResultsPage() {
  const { q = "" } = Route.useSearch();
  const { state, toggleShopWishlist, addToShopCart, isProductsLoading } = usePortal();

  const products = useMemo(() => (state.products || []).filter(isListed), [state.products]);
  const user = state.user;
  const wishlist = state.shopWishlist[user?.id || ""];

  // Responsive: detect desktop (md breakpoint = 768px)
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia("(min-width: 768px)");
    setIsDesktop(mql.matches);
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, []);

  const cardVariant = isDesktop ? "horizontal" as const : "default" as const;

  const { exact, near, corrected } = useMemo(() => searchProducts(products, q), [products, q]);
  const mainProducts = exact;
  // A full page of what was asked for needs no second-best list below it.
  const relatedProducts = exact.length >= ENOUGH ? [] : near.slice(0, MOST_NEAR);

  const totalFound = mainProducts.length + relatedProducts.length;

  return (
    <div className="min-h-[70svh] py-6 sm:py-12 px-4 lg:px-8 max-w-5xl mx-auto">
      <FadeUp className="mb-5 sm:mb-8">
        <h1 className="text-balance font-serif text-2xl leading-tight tracking-tight sm:text-4xl">Results for “{q || "everything"}”</h1>
        <p className="mt-1 text-sm text-muted-foreground">{isProductsLoading && products.length === 0 ? "Searching…" : `${mainProducts.length} ${mainProducts.length === 1 ? "piece" : "pieces"} found`}</p>
        {corrected && <p className="mt-1 text-sm text-foreground">Showing results for “{corrected}”</p>}
      </FadeUp>

      {/* Product Lists */}
      <div className="space-y-12">
        {isProductsLoading && products.length === 0 ? (
          <ProductGridSkeleton />
        ) : (
          <>
            {mainProducts.length > 0 && (
              <div className="grid grid-cols-3 md:grid-cols-1 gap-2 sm:gap-5">
                {mainProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    p={product}
                    toggleShopWishlist={toggleShopWishlist}
                    addToShopCart={addToShopCart}
                    wishlist={wishlist}
                    variant={cardVariant}
                  />
                ))}
              </div>
            )}

            {relatedProducts.length > 0 && (
              <div className="space-y-6 pt-6">
                <div className="text-left border-t border-white/10 pt-8 pb-2">
                  <h2 className="font-serif text-xl sm:text-2xl">Also close to your search</h2>
                </div>
                <div className="grid grid-cols-3 md:grid-cols-1 gap-2 sm:gap-6">
                  {relatedProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      p={product}
                      toggleShopWishlist={toggleShopWishlist}
                      addToShopCart={addToShopCart}
                      wishlist={wishlist}
                      variant={cardVariant}
                    />
                  ))}
                </div>
              </div>
            )}

            {!isProductsLoading && totalFound === 0 && (
              <FadeUp>
                <div className="liquid-glass border border-white/10 p-8 text-center space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Nothing matches that. Try a shorter word, like “shirt”.
                  </p>
                  <Link
                    to="/categories"
                    className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-accent hover:underline"
                  >
                    <span>Browse all fashion</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </FadeUp>
            )}
          </>
        )}
      </div>
    </div>
  );
}
