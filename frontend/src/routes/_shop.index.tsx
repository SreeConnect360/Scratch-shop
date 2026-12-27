import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { BestSellersSection } from "@/components/home/BestSellersSection";
import { BrandStorySection } from "@/components/home/BrandStorySection";
import { CampaignSection } from "@/components/home/CampaignSection";
import { CategoryRibbon } from "@/components/home/CategoryRibbon";
import { CategorySection } from "@/components/home/CategorySection";
import { CollectionStack } from "@/components/home/CollectionStack";
import { CustomSection } from "@/components/home/CustomSection";
import { HeroStage } from "@/components/home/HeroStage";
import { HomeBackdrop } from "@/components/home/HomeBackdrop";
import { NewArrivalsSection } from "@/components/home/NewArrivalsSection";
import { Rail } from "@/components/home/Rail";
import { RailProduct } from "@/components/home/RailProduct";
import { ReviewsSection, type FeaturedReview } from "@/components/home/ReviewsSection";
import { ServiceStrip } from "@/components/home/ServiceStrip";
import { getActiveSlides, SubBanner } from "@/components/home/SubBanner";
import { TrendingSection } from "@/components/home/TrendingSection";
import { useRecentlyViewed } from "@/hooks/use-recently-viewed";
import type { Product } from "@/lib/data";
import {
  countCategories,
  getLinkedCollection,
  getUnitsLeft,
  pickProducts,
  rankByDemand,
  rankBySales,
} from "@/lib/homepage-content";
import { getSectionTitle } from "@/lib/homepage-layout";
import { DEFAULT_HOMEPAGE_LAYOUT, usePortal } from "@/lib/portal-state";
import { getCollectionSlug } from "@/lib/slug";
import { cn } from "@/lib/utils";

const RAIL_SIZE = 8;
const CHART_SIZE = 6;
const MIN_SOLD_FOR_CHART = 3;
const CUSTOM_LINE_SIZE = 6;
const RECENT_SIZE = 8;
const MAX_COLLECTIONS = 5;
const DEFAULT_LOW_STOCK = 5;
/** These scenes use the full width of the screen; every other section keeps to the page column. */
const FULL_WIDTH = ["hero", "newArrivals"];

export const Route = createFileRoute("/_shop/")({
  head: () => ({
    meta: [
      { title: "ReeVibes — Fashion for women and men" },
      { name: "description", content: "Shop new arrivals, best sellers and curated collections at ReeVibes. Free shipping and 7-day returns." },
    ],
  }),
  component: ShopHome,
});

function ShopHome() {
  const { state, reloadHomepageLayout } = usePortal();
  const pageRef = useRef<HTMLDivElement>(null);
  const recentIds = useRecentlyViewed(state.user?.id);

  useEffect(() => {
    reloadHomepageLayout();
  }, [reloadHomepageLayout]);

  const products = useMemo(
    () => (state.products || []).filter((p) => !p.status || p.status.toUpperCase() === "PUBLISHED"),
    [state.products],
  );
  const isPreview = typeof window !== "undefined" && window.location.search.includes("preview=true");
  const saved = isPreview ? state.homepageLayoutDraft : state.homepageLayout;
  const layout: Record<string, any> = useMemo(() => ({ ...DEFAULT_HOMEPAGE_LAYOUT, ...saved }), [saved]);

  const collections = state.buckets || [];
  const newestCount = layout.newArrival?.productCount || layout.newArrivals?.productCount || RAIL_SIZE;
  const newest = useMemo(() => products.slice(0, newestCount), [products, newestCount]);
  const inDemand = useMemo(
    () => rankByDemand(products, state, newest),
    [products, newest, state.productViews, state.productCartAdditions, state.productPurchases],
  );

  const lines: Record<string, () => ReactNode> = {
    hero: () => (
      <>
        <HeroStage banners={layout.hero?.banners} newest={newest[0]} />
        <CategoryRibbon categories={countCategories(products)} />
      </>
    ),
    categories: () =>
      layout.categories?.items?.length > 0 && <CategorySection title={getSectionTitle(layout, "categories")} tiles={layout.categories.items} />,
    trending: () => {
      const chosen = layout.trending?.autoMode ? [] : pickProducts(products, layout.trending?.manualProducts);
      const shown = chosen.length > 0 ? chosen : inDemand.slice(0, RAIL_SIZE);
      return shown.length > 0 && <TrendingSection title={getSectionTitle(layout, "trending")} products={shown} />;
    },
    newArrivals: () => newest.length > 0 && <NewArrivalsSection title={getSectionTitle(layout, "newArrivals")} products={newest} />,
    campaign: () => {
      const linked = getLinkedCollection(layout.campaign?.redirectUrl, collections);
      return <CampaignSection campaign={layout.campaign} products={pickProducts(products, linked?.productIds)} />;
    },
    collections: () => {
      const config = layout.collections || {};
      const isFirst = (bucket: { id: string; name: string }) => [bucket.id, bucket.name].includes(config.bucketId || config.collectionId);
      const shown = collections
        .filter((bucket) => !bucket.hidden)
        .sort((a, b) => Number(isFirst(b)) - Number(isFirst(a)))
        .map((bucket) => {
          const pieces = pickProducts(products, bucket.productIds);
          const ownCover = isFirst(bucket) ? config.coverImage : undefined;
          return { id: bucket.id, name: bucket.name, slug: getCollectionSlug(bucket, collections), cover: ownCover || bucket.thumbnail || "", products: pieces };
        })
        .filter((collection) => collection.products.length > 0)
        .slice(0, MAX_COLLECTIONS);
      return shown.length > 0 && <CollectionStack title={getSectionTitle(layout, "collections")} collections={shown} />;
    },
    bestSellers: () => {
      const chosen = layout.bestSellers?.autoMode ? [] : pickProducts(products, layout.bestSellers?.manualProducts);
      if (chosen.length > 0) return <BestSellersSection title={getSectionTitle(layout, "bestSellers")} products={chosen} isRanked />;
      const sold = rankBySales(products, state).filter((p) => state.productPurchases[p.id] > 0);
      if (sold.length >= MIN_SOLD_FOR_CHART) {
        return <BestSellersSection title={getSectionTitle(layout, "bestSellers")} products={sold.slice(0, CHART_SIZE)} isRanked />;
      }
      // Too few sales to rank honestly, so the same space offers pieces from across the store.
      const others = [...products].reverse().filter((p) => !sold.includes(p));
      const mixed = [...sold, ...others].slice(0, CHART_SIZE);
      return mixed.length > 0 && <BestSellersSection title="More to discover" products={mixed} />;
    },
    limitedStock: () => {
      const threshold = layout.limitedStock?.threshold || DEFAULT_LOW_STOCK;
      const shown = products.filter((p) => getUnitsLeft(p) > 0 && getUnitsLeft(p) <= threshold).slice(0, RAIL_SIZE);
      return productRail("Last pieces", getSectionTitle(layout, "limitedStock"), shown, (p) => `Only ${getUnitsLeft(p)} left`);
    },
    influencerPicks: () =>
      productRail("Hand-picked", getSectionTitle(layout, "influencerPicks"), pickProducts(products, layout.influencerPicks?.products)),
    recentlyViewed: () =>
      productRail("Pick up where you left off", getSectionTitle(layout, "recentlyViewed"), pickProducts(products, recentIds.slice(0, RECENT_SIZE))),
    reviews: () => {
      const approved: FeaturedReview[] = Object.entries(state.productReviews || {}).flatMap(([productId, list]) =>
        (list || []).filter((review) => !review.status || review.status === "Approved").map((review) => ({ ...review, productId })),
      );
      const featured = approved.filter((review) => (layout.reviews?.featuredReviewIds || []).includes(review.id));
      const shown = featured.length > 0 ? featured : approved;
      return shown.length > 0 && <ReviewsSection title={getSectionTitle(layout, "reviews")} reviews={shown} products={products} />;
    },
    brandStory: () => <BrandStorySection story={layout.brandStory || {}} />,
  };

  const renderAddedSection = (id: string): ReactNode => {
    const section = layout[id];
    if (!section) return null;
    if (/^(sub)?banner-/.test(id)) {
      const slides = getActiveSlides(section);
      return slides.length > 0 && <SubBanner slides={slides} />;
    }
    const isSingleCollection = id.startsWith("bucket-");
    if (!isSingleCollection && !id.startsWith("section-")) return null;
    const ids: string[] = isSingleCollection ? [section.id] : section.bucketIds || [];
    const chosen = ids.flatMap((bucketId) => collections.find((b) => b.id === bucketId && !b.hidden) ?? []);
    const picked = pickProducts(products, section.productIds);
    const fromCollections = pickProducts(products, chosen.flatMap((b) => b.productIds || [])).filter((p) => !picked.includes(p));
    // A short pick is topped up from its own collections so the line fills the page.
    const pieces = isSingleCollection
      ? [...new Set(fromCollections)]
      : [...new Set([...picked, ...fromCollections])].slice(0, Math.max(picked.length, CUSTOM_LINE_SIZE));
    if (chosen.length === 0 && pieces.length === 0) return null;
    return (
      <CustomSection
        title={(isSingleCollection ? chosen[0]?.name : section.name) || "Our selection"}
        subtitle={section.subname}
        collections={chosen}
        allCollections={collections}
        sectionProducts={pieces}
        products={products}
      />
    );
  };

  return (
    <div ref={pageRef} className="relative">
      <HomeBackdrop page={pageRef} />
      <div className="relative z-10 space-y-14 pb-10 md:space-y-20">
        {(layout.sectionOrder as string[]).map((id) => {
          if (layout[id]?.enabled === false) return null;
          const content = lines[id] ? lines[id]() : renderAddedSection(id);
          if (!content) return null;
          return (
            <section key={id} id={id} className={cn(!FULL_WIDTH.includes(id) && "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8")}>
              {content}
            </section>
          );
        })}
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ServiceStrip />
        </div>
      </div>
    </div>
  );
}

function productRail(eyebrow: string, title: string, products: Product[], getWarning?: (product: Product) => string): ReactNode {
  if (products.length === 0) return null;
  return (
    <Rail eyebrow={eyebrow} title={title} action={{ label: "Shop all", href: "/categories" }}>
      {products.map((product) => (
        <RailProduct key={product.id} product={product} stockWarning={getWarning?.(product)} />
      ))}
    </Rail>
  );
}
