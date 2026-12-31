import { isListed } from "@/lib/bag";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, type ReactNode } from "react";
import { BrandStorySection } from "@/components/home/BrandStorySection";
import { CampaignSection } from "@/components/home/CampaignSection";
import { CategorySection } from "@/components/home/CategorySection";
import { CollectionSection } from "@/components/home/CollectionSection";
import { CustomSection } from "@/components/home/CustomSection";
import { HeroBanner } from "@/components/home/HeroBanner";
import { Rail } from "@/components/home/Rail";
import { RailProduct } from "@/components/home/RailProduct";
import { ReviewsSection, type FeaturedReview } from "@/components/home/ReviewsSection";
import { ShowroomSection } from "@/components/home/ShowroomSection";
import { getActiveSlides, SubBanner } from "@/components/home/SubBanner";
import { HomeSkeleton } from "@/components/shop/Skeletons";
import { useRecentlyViewed } from "@/hooks/use-recently-viewed";
import type { Product } from "@/lib/data";
import {
  getLinkedCollection,
  getUnitsLeft,
  pickProducts,
  rankByDemand,
  rankBySales,
} from "@/lib/homepage-content";
import { getSectionTitle } from "@/lib/homepage-layout";
import { DEFAULT_HOMEPAGE_LAYOUT, usePortal } from "@/lib/portal-state";
import { storeScripts } from "@/lib/seo";
import { getCollectionSlug } from "@/lib/slug";
import type { Storefront } from "@/lib/storefront";
import { cn } from "@/lib/utils";

const RAIL_SIZE = 8;
const MIN_SOLD_FOR_CHART = 3;
const CUSTOM_LINE_SIZE = 6;
const RECENT_SIZE = 8;
const DEFAULT_LOW_STOCK = 5;
/** These reach from edge to edge. */
const WIDE_SECTIONS = new Set(["hero", "showroom"]);

export const Route = createFileRoute("/_shop/")({
  head: ({ matches }) => ({
    scripts: storeScripts((matches[0]?.loaderData as Storefront | null | undefined)?.contact),
    meta: [
      { title: "ReeVibes — Fashion for women and men" },
      { name: "description", content: "Shop new arrivals, best sellers and curated collections at ReeVibes. Free shipping and 7-day returns." },
    ],
  }),
  component: ShopHome,
});

function ShopHome() {
  const { state, isProductsLoading } = usePortal();
  const recentIds = useRecentlyViewed(state.user?.id);

  const products = useMemo(
    () => (state.products || []).filter(isListed),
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
    hero: () => <HeroBanner banners={layout.hero?.banners} />,
    categories: () => (
      <CategorySection title={getSectionTitle(layout, "categories")} subtitle={layout.categories?.subtitle} tiles={layout.categories?.items ?? []} />
    ),
    trending: () => {
      const chosen = layout.trending?.autoMode ? [] : pickProducts(products, layout.trending?.manualProducts);
      const shown = chosen.length > 0 ? chosen : inDemand.slice(0, RAIL_SIZE);
      return productRail("What shoppers want now", getSectionTitle(layout, "trending"), shown, { href: "/trending" });
    },
    newArrivals: () => productRail("Just in", getSectionTitle(layout, "newArrivals"), newest, { href: "/new-arrivals" }),
    campaign: () => {
      const linked = getLinkedCollection(layout.campaign?.redirectUrl, collections);
      return <CampaignSection campaign={layout.campaign} fallbackImage={pickProducts(products, linked?.productIds)[0]?.image} />;
    },
    collections: () => {
      const config = layout.collections || {};
      const filled = collections.filter((bucket) => !bucket.hidden && pickProducts(products, bucket.productIds).length > 0);
      const bucket = filled.find(({ id, name }) => [id, name].includes(config.bucketId || config.collectionId)) ?? filled[0];
      if (!bucket) return null;
      return (
        <CollectionSection
          title={config.title?.trim() || bucket.name}
          slug={getCollectionSlug(bucket, collections)}
          cover={config.coverImage || bucket.thumbnail || ""}
          framing={config}
          products={pickProducts(products, bucket.productIds)}
        />
      );
    },
    showroom: () => {
      const filled = collections.filter((bucket) => !bucket.hidden && pickProducts(products, bucket.productIds).length > 0);
      const bucket = filled.find(({ id }) => id === layout.showroom?.bucketId) ?? filled[0];
      return bucket && <ShowroomSection collection={bucket} slug={getCollectionSlug(bucket, collections)} products={products} />;
    },
    bestSellers: () => {
      const chosen = layout.bestSellers?.autoMode ? [] : pickProducts(products, layout.bestSellers?.manualProducts);
      const sold = rankBySales(products, state).filter((p) => state.productPurchases[p.id] > 0);
      const ranked = chosen.length > 0 ? chosen : sold.length >= MIN_SOLD_FOR_CHART ? sold.slice(0, RAIL_SIZE) : [];
      if (ranked.length > 0) return productRail("Bought the most", getSectionTitle(layout, "bestSellers"), ranked, { href: "/bestsellers" });
      // Too few sales to rank honestly, so the same space offers pieces from across the store.
      const others = [...products].reverse().filter((p) => !sold.includes(p));
      return productRail("Across the store", "More to discover", [...sold, ...others].slice(0, RAIL_SIZE));
    },
    limitedStock: () => {
      const threshold = layout.limitedStock?.threshold || DEFAULT_LOW_STOCK;
      const shown = products.filter((p) => getUnitsLeft(p) > 0 && getUnitsLeft(p) <= threshold).slice(0, RAIL_SIZE);
      return productRail("Last pieces", getSectionTitle(layout, "limitedStock"), shown, { getWarning: (p) => `Only ${getUnitsLeft(p)} left` });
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
    brandStory: () => <BrandStorySection story={layout.brandStory || {}} products={products} />,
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

  if (isProductsLoading && products.length === 0) return <HomeSkeleton />;

  return (
    <div className="space-y-8 pb-8 md:space-y-20 md:pb-20">
      {(layout.sectionOrder as string[]).map((id) => {
        if (layout[id]?.enabled === false) return null;
        const content = lines[id] ? lines[id]() : renderAddedSection(id);
        if (!content) return null;
        return (
          <section key={id} id={id} className={cn(!WIDE_SECTIONS.has(id) && "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8")}>
            {content}
          </section>
        );
      })}
    </div>
  );
}

type RailOptions = { href?: string; getWarning?: (product: Product) => string };

function productRail(eyebrow: string, title: string, products: Product[], { href = "/categories", getWarning }: RailOptions = {}): ReactNode {
  if (products.length === 0) return null;
  return (
    <Rail eyebrow={eyebrow} title={title} action={{ label: "View all", href }}>
      {products.map((product) => (
        <RailProduct key={product.id} product={product} stockWarning={getWarning?.(product)} />
      ))}
    </Rail>
  );
}
