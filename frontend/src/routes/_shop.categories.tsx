import { ProductGridSkeleton } from "@/components/shop/Skeletons";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { FadeUp } from "@/components/motion/Reveal";
import { springs } from "@/lib/motion";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { SectionHeading } from "@/components/shop/SectionHeading";
import { FilterPanel } from "@/components/shop/filters/FilterPanel";
import { formatRupees } from "@/lib/product-pricing";
import { correctWords, countChoices, matchesChoices, matchesWish, NO_CHOICES, readWish, withoutPart, type ShopChoices, type WishPart } from "@/lib/shop-search";
import { arrangeProducts, type SortId } from "@/lib/product-sort";
import { isListed } from "@/lib/bag";
import { getGroupName, isForGender, isInGroup, listGroups } from "@/lib/product-groups";
import { usePortal } from "@/lib/portal-state";
import { useState, useEffect, useMemo } from "react";
import { Crown, Search, Sliders, X } from "@/components/icons";
import { z } from "zod";
import { cn } from "@/lib/utils";
import { findCollection, getCollectionSlug, slugify } from "@/lib/slug";
import { motion } from "framer-motion";
import { CollectionsShowroom } from "@/components/shop/collections/CollectionsShowroom";

const categoriesSearchSchema = z.object({
  gender: z.enum(["Men", "Women", "Unisex", "All"]).optional(),
  category: z.string().optional(),
  tag: z.string().optional(),
  bucketId: z.string().optional(),
  view: z.string().optional(),
  q: z.string().optional(),
  brand: z.string().optional(),
});

function getPageName({ view, bucketId, tag, brand, gender, category }: z.infer<typeof categoriesSearchSchema>): string {
  if (bucketId || view === "collections") return "Collections";
  if (tag === "New" || tag === "New Arrivals") return "New Arrivals";
  if (tag) return tag;
  if (brand) return brand.replace(/-/g, " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
  return [gender === "All" ? "" : gender, category].filter(Boolean).join(" ") || "All Fashion";
}

export const Route = createFileRoute("/_shop/categories")({
  validateSearch: (search) => categoriesSearchSchema.parse(search),
  head: ({ match }) => {
    const name = getPageName(match.search);
    const description = `Shop ${name.toLowerCase()} at ReeVibes. Free delivery across India and returns within 7 days.`;
    return { meta: [{ title: `${name} — ReeVibes` }, { name: "description", content: description }, { property: "og:title", content: `${name} — ReeVibes` }, { property: "og:description", content: description }] };
  },
  component: CategoriesPage,
});

const NEW_ARRIVAL_GROUPS = [
  { id: "newlyAdded", title: "Newly added" },
  { id: "women", title: "New for women" },
  { id: "men", title: "New for men" },
  { id: "unisex", title: "New unisex" },
  { id: "others", title: "More new pieces" },
] as const;

/** Gold pill that slides from the old choice to the new one. */
function FilterHighlight({ id }: { id: string }) {
  return (
    <motion.span
      layoutId={`filter-highlight-${id}`}
      aria-hidden="true"
      transition={springs.smooth}
      className="absolute inset-0 rounded-full bg-accent"
    />
  );
}

function CategoriesPage() {
  const { state, isProductsLoading } = usePortal();
  const searchParams = Route.useSearch();
  const navigate = useNavigate();
  
  const [styleInput, setStyleInput] = useState(searchParams.q || "");

  useEffect(() => {
    setStyleInput(searchParams.q || "");
  }, [searchParams.q]);

  const products = useMemo(() => {
    return ((state.products || []) as any[]).filter(isListed);
  }, [state.products]);

  const wish = useMemo(() => readWish(correctWords(searchParams.q || "", products)), [searchParams.q, products]);
  const genderFilter = searchParams.gender || wish.gender || "All";
  const tagFilter = searchParams.tag || wish.tag || "";
  // Addresses carry slugs ("atelier-royale"); show and match the real brand name.
  const brandFilter = useMemo(() => {
    const wanted = searchParams.brand;
    if (!wanted) return "";
    const names = products.flatMap((p: any) => [p.house, p.brand]).filter(Boolean) as string[];
    return names.find((name) => slugify(name) === slugify(wanted)) ?? wanted.replace(/-/g, " ");
  }, [products, searchParams.brand]);
  const activeBucket = findCollection(state.buckets, searchParams.bucketId);
  const activeBucketSlug = activeBucket && getCollectionSlug(activeBucket, state.buckets);

  // Older links name the collection by id; settle on the readable address.
  useEffect(() => {
    if (!activeBucketSlug || searchParams.bucketId === activeBucketSlug) return;
    navigate({
      to: "/categories",
      search: (prev: any) => ({ ...prev, bucketId: activeBucketSlug }),
      replace: true,
    });
  }, [activeBucketSlug, searchParams.bucketId, navigate]);

  // Orders count map per product across all orders & purchases
  const productOrdersCount = useMemo(() => {
    const counts: Record<string, number> = {};
    if (state.orders) {
      Object.values(state.orders).forEach((userOrders: any[]) => {
        (userOrders || []).forEach((order: any) => {
          (order.items || []).forEach((item: any) => {
            const pid = item.productId || item.id;
            if (pid) {
              counts[pid] = (counts[pid] || 0) + (Number(item.qty) || 1);
            }
          });
        });
      });
    }
    if (state.productPurchases) {
      Object.entries(state.productPurchases).forEach(([pid, num]) => {
        counts[pid] = (counts[pid] || 0) + (num || 0);
      });
    }
    return counts;
  }, [state.orders, state.productPurchases]);

  // Only groups that have something in them for the chosen gender.
  const availableCategories = useMemo(
    () => listGroups(products.filter((product: any) => isForGender(product, genderFilter))).map(({ name }) => name),
    [products, genderFilter],
  );
  const genders = useMemo(
    () => ["Women", "Men"].filter((gender) => products.some((product: any) => product.gender === gender)),
    [products],
  );

  const categoryFilter = searchParams.category
    ? getGroupName(searchParams.category.replace(/-/g, " "))
    : wish.categories[0] ?? "All";

  const filteredProducts = useMemo(() => {
    // Buttons on the page win over typed words.
    const wanted = { ...wish, gender: null, categories: searchParams.category ? [] : wish.categories };
    const list = products.filter((product: any) => {
      if (searchParams.bucketId && !activeBucket?.productIds.includes(product.id)) return false;
      if (!isForGender(product, genderFilter)) return false;
      if (searchParams.category && !isInGroup(product, categoryFilter)) return false;
      if (brandFilter && ![product.house, product.brand].some((name) => slugify(name || "").includes(slugify(brandFilter)))) return false;
      if (tagFilter === "Bestsellers" && product.tag !== "Bestseller" && !(productOrdersCount[product.id] > 0)) return false;
      return matchesWish(product, wanted);
    });

    // Sort logic
    if (tagFilter === "Trending") {
      list.sort((a, b) => {
        const ordersA = productOrdersCount[a.id] || 0;
        const ordersB = productOrdersCount[b.id] || 0;
        if (ordersB !== ordersA) {
          return ordersB - ordersA;
        }

        const ratingA = Number(a.rating || a.customRating || 0);
        const ratingB = Number(b.rating || b.customRating || 0);
        if (ratingB !== ratingA) {
          return ratingB - ratingA;
        }

        const reviewsA = (state.productReviews?.[a.id]?.length || 0) || Number(a.reviewCount || a.customReviewCount || 0);
        const reviewsB = (state.productReviews?.[b.id]?.length || 0) || Number(b.reviewCount || b.customReviewCount || 0);
        return reviewsB - reviewsA;
      });
    } else if (tagFilter === "New" || tagFilter === "New Arrivals") {
      list.sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        if (timeB !== timeA) return timeB - timeA;
        return b.id.localeCompare(a.id);
      });
    }

    return list;
  }, [products, searchParams, genderFilter, categoryFilter, tagFilter, brandFilter, productOrdersCount, wish, activeBucket, state.productReviews]);

  // Dedicated New Arrivals layout: active when on New Arrivals tag without a restrictive sub-filter
  const isNewArrivalsView = (tagFilter === "New" || tagFilter === "New Arrivals") && genderFilter === "All" && categoryFilter === "All" && !brandFilter;

  const [sort, setSort] = useState<SortId>("featured");
  const [choices, setChoices] = useState<ShopChoices>(NO_CHOICES);
  const [isFiltering, setIsFiltering] = useState(false);
  const visibleProducts = useMemo(
    () => arrangeProducts(filteredProducts.filter((product: any) => matchesChoices(product, choices)), sort, choices.isInStockOnly),
    [filteredProducts, sort, choices],
  );

  const newArrivalSections = useMemo(() => {
    if (!isNewArrivalsView) {
      return { newlyAdded: [], women: [], men: [], unisex: [], others: [] };
    }

    const sorted = [...visibleProducts];
    const usedIds = new Set<string>();

    // 1. Newly Added Releases: First 2 rows (top 10 newest catalog items for 5 items/row layout)
    const newlyAdded = sorted.slice(0, 10);
    newlyAdded.forEach((p) => usedIds.add(p.id));

    // 2. Women's Wear New Arrivals (deduplicated)
    const women = sorted.filter(
      (p) =>
        !usedIds.has(p.id) &&
        ((p.gender || "").toLowerCase() === "women" || (p.gender || "").toLowerCase() === "female")
    );
    women.forEach((p) => usedIds.add(p.id));

    // 3. Men's Wear New Arrivals (deduplicated)
    const men = sorted.filter(
      (p) =>
        !usedIds.has(p.id) &&
        ((p.gender || "").toLowerCase() === "men" || (p.gender || "").toLowerCase() === "male")
    );
    men.forEach((p) => usedIds.add(p.id));

    // 4. Unisex Wear New Arrivals (deduplicated)
    const unisex = sorted.filter(
      (p) =>
        !usedIds.has(p.id) &&
        ((p.gender || "").toLowerCase() === "unisex" || !p.gender || (p.gender || "").toLowerCase() === "all")
    );
    unisex.forEach((p) => usedIds.add(p.id));

    // 5. More New Releases (remaining deduplicated)
    const others = sorted.filter((p) => !usedIds.has(p.id));

    return { newlyAdded, women, men, unisex, others };
  }, [visibleProducts, isNewArrivalsView]);

  const showCollectionsGrid = searchParams.view === "collections" && !searchParams.bucketId;

  const unhiddenBuckets = useMemo(() => {
    if (!showCollectionsGrid) return [];
    return (state.buckets || [])
      .filter((b) => !b.hidden)
      .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }, [showCollectionsGrid, state.buckets]);


  let pageTitle = "All fashion";
  let pageEyebrow = "Shop";
  if (showCollectionsGrid) {
    pageTitle = "Collections";
    pageEyebrow = "Shop";
  } else if (brandFilter) {
    pageTitle = brandFilter;
    pageEyebrow = "Brand";
  } else if (tagFilter === "New" || tagFilter === "New Arrivals") {
    pageTitle = "New Arrivals";
    pageEyebrow = "Just in";
  } else if (tagFilter === "Trending") {
    pageTitle = "Trending";
    pageEyebrow = "Popular now";
  } else if (searchParams.bucketId) {
    pageTitle = activeBucket ? activeBucket.name : "Collection";
    pageEyebrow = "Collection";
  }

  const handleSearchChange = (val: string) => {
    setStyleInput(val);
    navigate({
      to: "/categories",
      search: (prev: any) => ({ ...prev, q: val || undefined }),
      replace: true,
    });
  };

  const leaveOut = (key: "brand" | "tag" | "bucketId") =>
    navigate({ to: "/categories", search: ({ [key]: _gone, ...rest }: any) => rest, replace: true });

  const clearAllFilters = () => {
    setStyleInput("");
    setChoices(NO_CHOICES);
    navigate({ to: "/categories", search: () => ({}), replace: true });
  };

  // Gender and category have their own buttons below; they are listed here only when they come from typed words.
  const spoken: [WishPart, string | false | null][] = [
    ["gender", !searchParams.gender && wish.gender],
    ["categories", !searchParams.category && wish.categories.join(", ")],
    ["size", wish.size && `Size ${wish.size}`],
    ["color", wish.color],
    ["price", wish.maxPrice !== null && `Under ${formatRupees(wish.maxPrice)}`],
    ["discount", wish.minDiscount !== null && `${wish.minDiscount}% off or more`],
    ["tag", !searchParams.tag && wish.tag],
  ];
  const { sizes, colors, minPrice, maxPrice } = choices;
  const activeChips: { label: string; onRemove: () => void }[] = [
    ...spoken.flatMap(([part, label]) => (label ? [{ label, onRemove: () => handleSearchChange(withoutPart(wish, part)) }] : [])),
    ...(searchParams.tag ? [{ label: searchParams.tag, onRemove: () => leaveOut("tag") }] : []),
    ...(brandFilter ? [{ label: brandFilter, onRemove: () => leaveOut("brand") }] : []),
    ...(searchParams.bucketId ? [{ label: activeBucket?.name ?? "Collection", onRemove: () => leaveOut("bucketId") }] : []),
    ...sizes.map((size) => ({ label: `Size ${size}`, onRemove: () => setChoices({ ...choices, sizes: sizes.filter((other) => other !== size) }) })),
    ...colors.map((color) => ({ label: color, onRemove: () => setChoices({ ...choices, colors: colors.filter((other) => other !== color) }) })),
    ...(minPrice !== null || maxPrice !== null
      ? [{ label: minPrice === null ? `Up to ${formatRupees(maxPrice!)}` : maxPrice === null ? `From ${formatRupees(minPrice)}` : `${formatRupees(minPrice)} to ${formatRupees(maxPrice)}`, onRemove: () => setChoices({ ...choices, minPrice: null, maxPrice: null }) }]
      : []),
    ...(choices.isInStockOnly ? [{ label: "In stock only", onRemove: () => setChoices({ ...choices, isInStockOnly: false }) }] : []),
  ];

  return (
    <div className="space-y-3 pb-16 sm:space-y-8 public-layout">
      {showCollectionsGrid && unhiddenBuckets.length > 0 ? (
        <CollectionsShowroom
          collections={unhiddenBuckets}
          products={products}
        />
      ) : (
      <header className="mt-3 px-4 lg:px-12 py-4 lg:py-10 border border-white/10 bg-white/5 rounded-3xl mx-4 lg:mx-8 relative overflow-hidden grain shadow-[0_4px_30px_rgba(0,0,0,0.1)]">
        <div className="absolute inset-0 bg-gradient-to-br from-accent/10 via-transparent to-transparent opacity-60 pointer-events-none" />
        <FadeUp className="hidden sm:block"><p className="editorial-eyebrow text-accent flex items-center gap-1.5"><Crown className="w-3.5 h-3.5 text-accent" /> {pageEyebrow}</p></FadeUp>
        <FadeUp><h1 className="text-balance font-serif text-2xl sm:mt-3 sm:text-4xl lg:text-5xl text-foreground font-bold leading-[1.05]">{pageTitle}</h1></FadeUp>
        <FadeUp>
          <p className="mt-1.5 hidden max-w-xl text-sm text-muted-foreground sm:block lg:mt-4">
            {showCollectionsGrid
              ? "Pick a collection to see its pieces."
              : "Describe what you want in your own words, or pick a category below."}
          </p>
        </FadeUp>
        
        {/* Style Your Fashion Search Bar */}
        {!showCollectionsGrid && (
          <div className="relative w-full max-w-2xl mt-3 sm:mt-6">
            <input
              type="search"
              aria-label="Describe what you are looking for"
              placeholder="Try “men's shirts under 1500”"
              value={styleInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full bg-white/10 border border-white/20 focus:border-accent pl-11 pr-6 py-2.5 sm:py-4 rounded-full text-xs outline-none transition-all placeholder:text-muted-foreground/60 text-foreground shadow-lg"
            />
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-accent" />
            {styleInput && (
              <button
                aria-label="Clear search"
                onClick={() => handleSearchChange("")}
                className="absolute right-4 top-1/2 -translate-y-1/2 p-1 rounded-full bg-foreground/10 hover:bg-foreground/20 text-foreground transition-all cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </header>
      )}

      {/* Dynamic Filter Chips Section */}
      {!showCollectionsGrid && activeChips.length > 0 && (
        <section className="px-6 lg:px-16 py-4 flex flex-wrap gap-2 items-center bg-transparent">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground mr-2 font-bold">Filters:</span>
          {activeChips.map((chip, idx) => (
            <div key={idx} className="flex items-center gap-1.5 bg-accent/10 border border-accent/35 text-accent rounded-full py-1.5 px-3 text-[10px] uppercase tracking-wider font-bold shadow-sm">
              <span>{chip.label}</span>
              <button aria-label={`Remove ${chip.label}`} onClick={chip.onRemove} className="p-0.5 rounded-full hover:bg-accent/25 transition-all text-accent cursor-pointer">
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
          <button
            onClick={clearAllFilters}
            className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground hover:text-accent underline transition-colors cursor-pointer"
          >
            Clear All
          </button>
        </section>
      )}

      {/* Category Tabs & Quick Filter Controls */}
      {!showCollectionsGrid && (
        <section className="px-4 sm:px-6 lg:px-16 pt-2 pb-2 space-y-4">
          {/* Horizontal Category Navigation Bar */}
          <div className="flex items-center justify-between gap-4 flex-wrap pb-3 border-b border-white/10">
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-1 max-w-full">
              {["All", ...availableCategories].map((cat) => {
                const isSelected = (cat === "All" && categoryFilter === "All") || (categoryFilter.toLowerCase() === cat.toLowerCase());
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      navigate({
                        to: "/categories",
                        search: (prev: any) => ({
                          ...prev,
                          category: cat === "All" ? undefined : cat,
                        }),
                        replace: true,
                      });
                    }}
                    className={cn(
                      "relative min-h-10 px-4 rounded-full text-xs font-semibold tracking-wider transition-colors duration-200 uppercase whitespace-nowrap cursor-pointer",
                      isSelected
                        ? "border border-transparent text-obsidian font-bold"
                        : "bg-white/5 hover:bg-white/10 text-muted-foreground hover:text-foreground border border-white/10"
                    )}
                  >
                    {isSelected && <FilterHighlight id="category" />}
                    <span className="relative">{cat}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:gap-3">
              {/* Gender Filters */}
              {genders.length > 1 && <div className="flex items-center gap-1 bg-white/5 border border-white/10 p-1 rounded-full text-[10px] uppercase font-bold tracking-wider">
                {["All", ...genders].map((g) => {
                  const isSelected = genderFilter === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        navigate({
                          to: "/categories",
                          search: (prev: any) => ({
                            ...prev,
                            gender: g === "All" ? undefined : (g as any),
                          }),
                          replace: true,
                        });
                      }}
                      className={cn(
                        "relative min-h-9 px-3 rounded-full transition-colors cursor-pointer",
                        isSelected
                          ? "text-obsidian font-bold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {isSelected && <FilterHighlight id="gender" />}
                      <span className="relative">{g}</span>
                    </button>
                  );
                })}
              </div>}

              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setIsFiltering(true)}
                className="ml-auto inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-foreground/15 px-4 text-xs font-semibold text-foreground transition-colors hover:border-accent"
              >
                <Sliders className="h-4 w-4 text-accent" /> Sort and filter
                {countChoices(choices) + Number(sort !== "featured") > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold tabular-nums text-black">{countChoices(choices) + Number(sort !== "featured")}</span>
                )}
              </button>

              <span aria-live="polite" className="text-xs text-muted-foreground tabular-nums max-sm:w-full">
                {visibleProducts.length} {visibleProducts.length === 1 ? "piece" : "pieces"}
              </span>
            </div>
          </div>
        </section>
      )}

      {isFiltering && (
        <FilterPanel products={filteredProducts} count={visibleProducts.length} choices={choices} sort={sort} onChange={setChoices} onSort={setSort} onClose={() => setIsFiltering(false)} />
      )}

      {/* Main Content Area: Collections Grid OR New Arrivals Multi-Row View OR Standard Product Grid */}
      {showCollectionsGrid ? (
        unhiddenBuckets.length === 0 && !isProductsLoading && (
          <p className="mx-4 rounded-3xl border border-white/10 bg-white/5 px-6 py-24 text-center text-sm text-muted-foreground lg:mx-16">
            No collections are currently published.
          </p>
        )
      ) : (
        <div className="space-y-12 px-4 py-2 sm:px-6 sm:py-6 lg:px-16">
          {isProductsLoading && state.products.length === 0 ? (
            <ProductGridSkeleton />
          ) : visibleProducts.length === 0 ? (
            <div className="flex flex-col items-center gap-5 rounded-3xl border border-white/10 bg-white/5 px-6 py-20 text-center">
              <Search className="h-8 w-8 text-gold" strokeWidth={1.5} />
              <h2 className="font-serif text-2xl">Nothing matches those filters</h2>
              <p className="max-w-sm text-sm text-muted-foreground">Remove a filter, or start again with the full catalogue.</p>
              <button type="button" onClick={clearAllFilters} className="gold-btn">
                Show all pieces
              </button>
            </div>
          ) : isNewArrivalsView && sort === "featured" ? (
            NEW_ARRIVAL_GROUPS.filter(({ id }) => newArrivalSections[id].length > 0).map(({ id, title }) => (
              <section key={id} className="space-y-5">
                <SectionHeading
                  title={title}
                  aside={
                    <span className="ml-auto shrink-0 text-sm text-muted-foreground">
                      {newArrivalSections[id].length} {newArrivalSections[id].length === 1 ? "piece" : "pieces"}
                    </span>
                  }
                />
                <ProductGrid products={newArrivalSections[id]} />
              </section>
            ))
          ) : (
            <ProductGrid products={visibleProducts} />
          )}
        </div>
      )}
    </div>
  );
}
