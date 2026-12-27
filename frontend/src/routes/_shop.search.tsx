import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { useState, useEffect } from "react";
import { usePortal } from "@/lib/portal-state";
import { ArrowRight } from "lucide-react";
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

function SearchResultsPage() {
  const { q = "" } = Route.useSearch();
  const { state, toggleShopWishlist, addToShopCart, reloadProducts, isProductsLoading } = usePortal();

  // Force refetch backend products on search page load to ensure real DB products are evaluated
  useEffect(() => {
    if (reloadProducts) {
      (reloadProducts as any)(true);
    }
  }, [reloadProducts]);

  // Display all live published products from database catalog
  const products = (state.products || []).filter(
    p => (!p.status || p.status === "PUBLISHED" || p.status === "published") &&
    p.visibility !== "HIDDEN"
  );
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

  // Split query into keywords
  const keywords = q.toLowerCase().trim().split(/\s+/).filter(Boolean);

  let mainProducts: typeof products = [];
  let relatedProducts: typeof products = [];

  if (keywords.length > 0) {
    products.forEach((p: any) => {
      let score = 0;
      keywords.forEach((kw: string) => {
        const name = (p.name || "").toLowerCase();
        const house = (p.house || "").toLowerCase();
        const category = (p.category || "").toLowerCase();
        const gender = (p.gender || "").toLowerCase();
        const fabric = (p.fabricMaterial || "").toLowerCase();
        const tags = (p.tags || []).map((t: string) => t.toLowerCase());
        const tag = (p.tag || "").toLowerCase();

        // Check gender
        if (["men", "man", "gentlemen", "boy", "male"].includes(kw)) {
          if (gender === "men" || gender === "unisex") {
            score++;
            return;
          }
        }
        if (["women", "woman", "lady", "ladies", "girl", "female"].includes(kw)) {
          if (gender === "women" || gender === "unisex") {
            score++;
            return;
          }
        }

        // Check category (handle plurals/singulars)
        const catNorm = category.replace("s", "");
        const kwNorm = kw.replace("s", "");
        if (catNorm.includes(kwNorm) || kwNorm.includes(catNorm)) {
          score++;
          return;
        }

        // Check general text fields
        if (
          name.includes(kw) ||
          house.includes(kw) ||
          fabric.includes(kw) ||
          tag.includes(kw) ||
          tags.some((t: string) => t.includes(kw))
        ) {
          score++;
          return;
        }
      });

      if (score === keywords.length) {
        mainProducts.push(p);
      } else if (score > 0) {
        relatedProducts.push(p);
      }
    });
  } else {
    mainProducts = products;
  }

  const totalFound = mainProducts.length + relatedProducts.length;

  return (
    <div className="min-h-[70svh] py-6 sm:py-12 px-4 lg:px-8 max-w-5xl mx-auto">
      <FadeUp className="mb-5 sm:mb-8">
        <h1 className="text-balance font-serif text-2xl leading-tight tracking-tight sm:text-4xl">Results for “{q || "everything"}”</h1>
        <p className="mt-1 text-sm text-muted-foreground">{isProductsLoading ? "Searching…" : `${totalFound} ${totalFound === 1 ? "piece" : "pieces"} found`}</p>
      </FadeUp>

      {/* Product Lists */}
      <div className="space-y-12">
        {isProductsLoading && products.length === 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-1 gap-4 sm:gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="glass rounded-2xl md:rounded-3xl h-48 animate-pulse bg-white/5 p-4 flex flex-col md:flex-row gap-4 border border-white/10">
                <div className="w-full md:w-48 h-full bg-white/10 rounded-xl shrink-0" />
                <div className="flex-1 space-y-3 py-2">
                  <div className="h-5 bg-white/10 rounded w-3/4" />
                  <div className="h-3 bg-white/5 rounded w-1/2" />
                  <div className="h-3 bg-white/5 rounded w-1/4 mt-auto" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {mainProducts.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-1 gap-4 sm:gap-5">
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
                <div className="grid grid-cols-2 md:grid-cols-1 gap-4 sm:gap-6">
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
