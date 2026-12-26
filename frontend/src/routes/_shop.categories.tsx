import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { FadeUp, ease } from "@/components/motion/Reveal";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { SectionHeading } from "@/components/shop/SectionHeading";
import { arrangeProducts, SORT_OPTIONS, type SortId } from "@/lib/product-sort";
import { PRODUCTS } from "@/lib/data";
import { usePortal } from "@/lib/portal-state";
import { useState, useEffect, useContext, useRef, useCallback, useMemo } from "react";
import { ChevronDown, Crown, Search, X } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { QuickAddContext, useShopNotification } from "./_shop";
import { cn } from "@/lib/utils";
import { findCollection, getCollectionSlug, slugify } from "@/lib/slug";
import { motion } from "framer-motion";
import { ProductCard } from "@/components/public/ProductCard";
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
  if (brand) return "Designer Edit";
  return [gender === "All" ? "" : gender, category].filter(Boolean).join(" ") || "All Fashion";
}

export const Route = createFileRoute("/_shop/categories")({
  validateSearch: (search) => categoriesSearchSchema.parse(search),
  head: ({ match }) => ({ meta: [{ title: `${getPageName(match.search)} — ReeVibes` }] }),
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
      transition={{ duration: 0.35, ease }}
      className="absolute inset-0 rounded-full bg-accent"
    />
  );
}

interface StyleFilters {
  gender?: "Men" | "Women" | "Unisex";
  category?: string;
  categories?: string[];
  size?: string;
  color?: string;
  priceLimit?: number;
  tag?: string;
  fabric?: string;
  brand?: string;
  discountLimit?: number; // e.g. minimum discount percentage
  customTags?: string[];
}

function parseStyleQuery(q: string): StyleFilters {
  let query = q.toLowerCase().replace(/['’]s\b/g, "");
  
  // Strip conversational filler words
  query = query.replace(/\b(show|me|find|get|please|i|want|search|for|a|an|the|look|display|view|products|related|to|items|matching)\b/g, " ").replace(/\s+/g, " ").trim();
  
  const filters: StyleFilters = {};

  // 1. Gender Match
  if (/\b(men|man|gentlemen|boy|male)s?\b/.test(query)) {
    filters.gender = "Men";
  } else if (/\b(women|woman|lady|ladies|girl|female)s?\b/.test(query)) {
    filters.gender = "Women";
  } else if (/\b(unisex|both|all)s?\b/.test(query)) {
    filters.gender = "Unisex";
  }

  // 2. Category Match (check T-Shirts first)
  const matchedCategories: string[] = [];
  if (/\b(t-shirt|t shirt|tshirt)s?\b/.test(query)) matchedCategories.push("T-Shirts");
  if (/\bshirts?\b/.test(query) && !matchedCategories.includes("T-Shirts")) matchedCategories.push("Shirts");
  if (/\b(top|blouse)s?\b/.test(query)) matchedCategories.push("Tops");
  if (/\b(bottom|pant|trouser|jean|skirt)s?\b/.test(query)) matchedCategories.push("Bottoms");
  if (/\b(accessories|accessory|bag|shoe|heel|belt)s?\b/.test(query)) matchedCategories.push("Accessories");
  if (/\b(couture|gown|dress)es?\b/.test(query)) matchedCategories.push("Couture");
  if (/\bhoodies?\b/.test(query)) matchedCategories.push("Hoodies");
  if (/\bcargos?\b/.test(query)) matchedCategories.push("Cargos");

  if (matchedCategories.length > 0) {
    filters.categories = matchedCategories;
    filters.category = matchedCategories[0];
  }

  // 3. Size Match (XS, S, M, L, XL, 2XL, 3XL, 4XL, XXL, XXXL, XXXXL)
  const sizeMatch = query.match(/\b(xs|s|m|l|xl|2xl|3xl|4xl|xxl|xxxl|xxxxl)\b/);
  if (sizeMatch) {
    filters.size = sizeMatch[1].toUpperCase();
  }

  // 4. Price Limit Match
  const priceMatch = query.match(/\b(?:under|below|less than|max|budget)\s*(?:rs\.?|inr|₹)?\s*(\d+[\d,]*)\b/);
  if (priceMatch) {
    const rawVal = priceMatch[1].replace(/,/g, "");
    filters.priceLimit = parseInt(rawVal, 10);
  } else {
    const fallbackPriceMatch = query.match(/(?:rs\.?|inr|₹)\s*(\d+[\d,]*)\b/);
    if (fallbackPriceMatch) {
      const rawVal = fallbackPriceMatch[1].replace(/,/g, "");
      filters.priceLimit = parseInt(rawVal, 10);
    }
  }

  // 5. Color Match
  const colors = ["black", "white", "red", "blue", "green", "pink", "yellow", "orange", "grey", "gray", "purple", "gold", "silver", "brown", "beige", "navy", "noir"];
  for (const c of colors) {
    if (new RegExp(`\\b${c}\\b`).test(query)) {
      filters.color = c === "noir" ? "black" : c;
      break;
    }
  }

  // 6. Tag Match
  if (/\b(new|latest|arrival)s?\b/.test(query)) {
    filters.tag = "New Arrivals";
  } else if (/\b(trend|trending|popular|hot)s?\b/.test(query)) {
    filters.tag = "Trending";
  } else if (/\b(best|bestseller|best selling)s?\b/.test(query)) {
    filters.tag = "Bestsellers";
  }

  // 7. Fabric Match
  const fabrics = ["cotton", "silk", "polyester", "denim", "leather", "wool", "linen", "velvet", "satin", "crepe", "georgette", "nylon", "viscose"];
  for (const f of fabrics) {
    if (new RegExp(`\\b${f}\\b`).test(query)) {
      filters.fabric = f;
      break;
    }
  }

  // 8. Discount Match
  const discountMatch = query.match(/\b(\d+)\s*%\s*(?:off|discount)?\b/) || query.match(/\b(?:off|discount of)\s*(\d+)\s*%\b/);
  if (discountMatch) {
    filters.discountLimit = parseInt(discountMatch[1], 10);
  }

  // 9. Custom Tags Match
  const customTagsList = ["hoodie", "cargo", "jacket", "coat", "suit", "blazer", "trench", "sweater", "cardigan", "shorts"];
  const matchedTags: string[] = [];
  for (const t of customTagsList) {
    if (new RegExp(`\\b${t}s?\\b`).test(query)) {
      matchedTags.push(t);
    }
  }
  if (matchedTags.length > 0) {
    filters.customTags = matchedTags;
  }

  // 10. Brand Match
  const knownBrands = ["maison lumière", "atelier reine", "studio onyx", "curvy couture", "rose éternelle", "velvet & co", "atelier royale", "maison curation"];
  for (const b of knownBrands) {
    if (query.includes(b)) {
      filters.brand = b;
      break;
    }
  }

  return filters;
}

function CategoriesPage() {
  const { state, toggleShopWishlist, addToShopCart, reloadProducts } = usePortal();
  const searchParams = Route.useSearch();
  const quickAdd = useContext(QuickAddContext);
  const navigate = useNavigate();
  
  const [styleInput, setStyleInput] = useState(searchParams.q || "");

  // Re-verify latest catalog from Supabase on mount across any device/session
  useEffect(() => {
    if (reloadProducts) {
      reloadProducts(true);
    }
  }, [reloadProducts]);

  useEffect(() => {
    setStyleInput(searchParams.q || "");
  }, [searchParams.q]);

  const products = useMemo(() => {
    const rawList = (state.products && state.products.length > 0) ? state.products : PRODUCTS;
    return (rawList as any[]).filter((p: any) => {
      const st = String(p.status || "PUBLISHED").toUpperCase();
      const vis = String(p.visibility || "VISIBLE").toUpperCase();
      return st !== "DELETED" && st !== "DRAFT" && vis !== "HIDDEN";
    });
  }, [state.products]);

  const parsedFilters = useMemo(() => parseStyleQuery(searchParams.q || ""), [searchParams.q]);
  
  const genderFilter = searchParams.gender || parsedFilters.gender || "All";
  const categoriesFilter = parsedFilters.categories || [];
  const sizeFilter = parsedFilters.size || "";
  const colorFilter = parsedFilters.color || "";
  const priceLimitFilter = parsedFilters.priceLimit || null;
  const tagFilter = searchParams.tag || parsedFilters.tag || "";
  // Addresses carry slugs ("atelier-royale"); show and match the real brand name.
  const brandFilter = useMemo(() => {
    const wanted = searchParams.brand;
    if (!wanted) return parsedFilters.brand || "";
    const names = products.flatMap((p: any) => [p.house, p.brand]).filter(Boolean) as string[];
    return names.find((name) => slugify(name) === slugify(wanted)) ?? wanted.replace(/-/g, " ");
  }, [products, searchParams.brand, parsedFilters.brand]);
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

  // Available unique categories extracted dynamically from Supabase products + baseline catalog
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    ["All", "Tops", "Shirts", "T-Shirts", "Bottoms", "Dresses", "Hoodies", "Cargos", "Accessories"].forEach(c => set.add(c));
    products.forEach((p: any) => {
      if (p.category && typeof p.category === "string" && p.category.trim()) {
        const catName = p.category.trim();
        const formatted = catName.charAt(0).toUpperCase() + catName.slice(1);
        set.add(formatted);
      }
      if (Array.isArray(p.categoriesList)) {
        p.categoriesList.forEach((c: string) => {
          if (c && typeof c === "string" && c.trim()) {
            const formatted = c.trim().charAt(0).toUpperCase() + c.trim().slice(1);
            set.add(formatted);
          }
        });
      }
    });
    return Array.from(set);
  }, [products]);

  const categoryFilter = searchParams.category
    ? (availableCategories.find((name) => slugify(name) === slugify(searchParams.category!)) ?? searchParams.category)
    : parsedFilters.category || "All";

  const parsePrice = useCallback((priceStr: string): number => {
    return Number(priceStr.replace(/[^0-9.]/g, ""));
  }, []);

  const filteredProducts = useMemo(() => {
    const getTrendingScore = (pId: string) => {
      const views = state.productViews?.[pId] || 0;
      const additions = state.productCartAdditions?.[pId] || 0;
      const purchases = state.productPurchases?.[pId] || 0;
      const reviews = state.productReviews?.[pId] || [];
      const avgRating = reviews.length > 0 ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) : 0;
      return views + additions * 3 + purchases * 5 + avgRating * 10;
    };

    const list = products.filter(p => {
      // 1. Bucket ID Search
      if (searchParams.bucketId) {
        if (!activeBucket || !activeBucket.productIds.includes(p.id)) return false;
      }

      // 2. Gender filtering
      if (genderFilter !== "All") {
        if (p.gender !== genderFilter && p.gender !== "Unisex") {
          return false;
        }
      }

      // 3. Category filtering (Robust support for category string and categories array)
      if (categoriesFilter.length > 0) {
        const matchesCategory = categoriesFilter.some(cat => {
          const catLower = cat.toLowerCase();
          const pCatLower = (p.category || "").toLowerCase();
          const pTypeLower = (p.type || "").toLowerCase();
          const pList = Array.isArray(p.categoriesList) ? p.categoriesList.map((c: string) => c.toLowerCase()) : [];
          return pCatLower.includes(catLower) || catLower.includes(pCatLower) || pTypeLower.includes(catLower) || pList.includes(catLower);
        });
        if (!matchesCategory) return false;
      } else if (categoryFilter !== "All") {
        const targetCatLower = categoryFilter.toLowerCase();
        const pCatLower = (p.category || "").toLowerCase();
        const pTypeLower = (p.type || "").toLowerCase();
        const pList = Array.isArray(p.categoriesList) ? p.categoriesList.map((c: string) => c.toLowerCase()) : [];
        const matches = pCatLower === targetCatLower || pCatLower.includes(targetCatLower) || targetCatLower.includes(pCatLower) || pTypeLower === targetCatLower || pList.includes(targetCatLower);
        if (!matches) return false;
      }

      // 4. Size filtering
      if (sizeFilter) {
        const productSizes = p.sizes || ["XS", "S", "M", "L", "XL", "XXL"];
        if (!productSizes.includes(sizeFilter)) {
          return false;
        }
      }

      // 5. Color filtering
      if (colorFilter) {
        const nameLower = (p.name || "").toLowerCase();
        const houseLower = (p.house || "").toLowerCase();
        const isBlack = colorFilter === "black" && (nameLower.includes("black") || nameLower.includes("noir") || houseLower.includes("noir"));
        const genericMatch = nameLower.includes(colorFilter) || houseLower.includes(colorFilter);
        if (!isBlack && !genericMatch) {
          return false;
        }
      }

      // 6. Price Limit filtering
      if (priceLimitFilter !== null) {
        const priceVal = parsePrice(p.price);
        if (priceVal > priceLimitFilter) {
          return false;
        }
      }

      // 6.1 Fabric filtering
      if (parsedFilters.fabric) {
        const fabricLower = (p.fabricMaterial || "").toLowerCase();
        if (!fabricLower.includes(parsedFilters.fabric)) {
          return false;
        }
      }

      // 6.2 Discount filtering
      if (parsedFilters.discountLimit !== undefined) {
        const actual = parseFloat(String(p.originalPrice || "").replace(/[^0-9.]/g, ""));
        const disc = parseFloat(String(p.price || "").replace(/[^0-9.]/g, ""));
        const pct = (actual && disc && actual > disc) ? Math.round(((actual - disc) / actual) * 100) : 0;
        if (pct < parsedFilters.discountLimit) {
          return false;
        }
      }

      // 6.3 Custom Tags filtering
      if (parsedFilters.customTags && parsedFilters.customTags.length > 0) {
        const productTags = (p.tags || []).map((t: string) => t.toLowerCase());
        const hasMatchingTag = parsedFilters.customTags.some(t => 
          productTags.some((pt: string) => pt.includes(t)) || (p.name || "").toLowerCase().includes(t)
        );
        if (!hasMatchingTag) {
          return false;
        }
      }

      // 6.4 Brand filtering
      if (brandFilter) {
        const bLower = brandFilter.trim().toLowerCase();
        const pHouse = (p.house || "").trim().toLowerCase();
        const pBrand = (p.brand || "").trim().toLowerCase();
        const matchesBrand = pHouse === bLower || pBrand === bLower || pHouse.includes(bLower) || pBrand.includes(bLower);
        if (!matchesBrand) return false;
      }

      // 7. Tag filtering
      if (tagFilter === "New" || tagFilter === "New Arrivals") {
        // All published catalog items are eligible for new releases curation
      } else if (tagFilter === "Trending") {
        // All published items are eligible for trending curation, ranked by orders/rating/reviews
      } else if (tagFilter === "Bestsellers") {
        const purchases = productOrdersCount[p.id] || state.productPurchases?.[p.id] || 0;
        if (p.tag !== "Bestseller" && purchases < 1) return false;
      }

      // 8. Keyword match for remaining parts
      const remainingQuery = styleInput
        .replace(/\b(show|me|find|get|please|i|want|search|for|a|an|the|look|display|view|products|related|to|items|matching)\b/gi, "")
        .replace(/\b(men|man|gentlemen|boy|male|women|woman|lady|ladies|girl|female)s?\b/gi, "")
        .replace(/\b(t-custom-custom-shirts?|t-shirts?|t shirts?|tshirts?|shirts?|tops?|bottoms?|pants?|trousers?|accessories?|couture|gown|dress)s?\b/gi, "")
        .replace(/\b(xs|s|m|l|xl|2xl|3xl|4xl|xxl|xxxl|xxxxl)\b/gi, "")
        .replace(/\b(black|white|red|blue|green|pink|yellow|orange|grey|gray|purple|gold|silver|brown|beige|navy|noir|cotton|silk|polyester|denim|leather|wool|linen|velvet|satin|crepe|georgette|nylon|viscose)\b/gi, "")
        .replace(/\b(?:under|below|less than|max|budget)\s*(?:rs\.?|inr|₹)?\s*\d+[\d,]*\b/gi, "")
        .replace(/(?:rs\.?|inr|₹)\s*\d+[\d,]*\b/gi, "")
        .replace(/\b(new|latest|arrival|trend|trending|popular|hot|best|bestseller|best selling)s?\b/gi, "")
        .replace(/\b\d+\s*%\s*(?:off|discount)?\b/gi, "")
        .replace(/\b(?:off|discount of)\s*\d+\s*%\b/gi, "")
        .replace(/\s+/g, " ")
        .trim();

      if (remainingQuery) {
        const keywords = remainingQuery.toLowerCase().split(/\s+/);
        const nameLower = (p.name || "").toLowerCase();
        const houseLower = (p.house || "").toLowerCase();
        const matches = keywords.every((kw: string) => nameLower.includes(kw) || houseLower.includes(kw));
        if (!matches) return false;
      }

      return true;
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
  }, [products, searchParams, genderFilter, categoryFilter, categoriesFilter, sizeFilter, colorFilter, priceLimitFilter, tagFilter, brandFilter, productOrdersCount, parsedFilters, styleInput, parsePrice, activeBucket, state.productViews, state.productCartAdditions, state.productPurchases, state.productReviews]);

  // Dedicated New Arrivals layout: active when on New Arrivals tag without a restrictive sub-filter
  const isNewArrivalsView = (tagFilter === "New" || tagFilter === "New Arrivals") && genderFilter === "All" && categoryFilter === "All" && !brandFilter;

  const [sort, setSort] = useState<SortId>("featured");
  const [isInStockOnly, setIsInStockOnly] = useState(false);
  const visibleProducts = useMemo(
    () => arrangeProducts(filteredProducts, sort, isInStockOnly),
    [filteredProducts, sort, isInStockOnly],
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

  const userWishlist = state.user ? (state.shopWishlist[state.user.id] || []) : [];

  let pageTitle = "Fashion Curation";
  let pageEyebrow = "Style Your Fashion";
  if (showCollectionsGrid) {
    pageTitle = "Collections Curation";
    pageEyebrow = "EDITORIAL LOOKBOOKS";
  } else if (brandFilter) {
    pageTitle = `${brandFilter} Atelier`;
    pageEyebrow = "DESIGNER BRAND EDIT";
  } else if (tagFilter === "New" || tagFilter === "New Arrivals") {
    pageTitle = "New Arrivals";
    pageEyebrow = "LATEST ATELIER RELEASES";
  } else if (tagFilter === "Trending") {
    pageTitle = "Trending Curation";
    pageEyebrow = "HIGH-FIDELITY STATEMENTS";
  } else if (searchParams.bucketId) {
    pageTitle = activeBucket ? activeBucket.name : "Collection Curation";
    pageEyebrow = "EDITORIAL EDIT SET";
  }

  const handleSearchChange = (val: string) => {
    setStyleInput(val);
    navigate({
      to: "/categories",
      search: (prev: any) => ({ ...prev, q: val || undefined }),
      replace: true,
    });
  };

  const clearFilter = (filterType: string) => {
    let newQ = styleInput;
    if (filterType === "brand") {
      navigate({
        to: "/categories",
        search: (prev: any) => {
          const next = { ...prev };
          delete next.brand;
          return next;
        },
      });
      return;
    }
    if (filterType === "gender") {
      navigate({
        to: "/categories",
        search: (prev: any) => {
          const next = { ...prev };
          delete next.gender;
          return next;
        },
      });
      return;
    }
    if (filterType === "tag") {
      navigate({
        to: "/categories",
        search: (prev: any) => {
          const next = { ...prev };
          delete next.tag;
          return next;
        },
      });
      return;
    }
    if (filterType === "bucketId") {
      navigate({
        to: "/categories",
        search: (prev: any) => {
          const next = { ...prev };
          delete next.bucketId;
          return next;
        },
      });
      return;
    }

    if (filterType === "category") {
      navigate({
        to: "/categories",
        search: (prev: any) => {
          const next = { ...prev };
          delete next.category;
          return next;
        },
        replace: true,
      });
      newQ = newQ.replace(/\b(shirts?|t-shirts?|t shirts?|tshirts?|tops?|bottoms?|pants?|trousers?|accessories?|couture|gown|dress)es?\b/gi, "").trim();
    } else if (filterType === "size") {
      newQ = newQ.replace(/\b(xs|s|m|l|xl|xxl)\b/gi, "").trim();
    } else if (filterType === "color") {
      const colorsPattern = new RegExp(`\\b(black|white|red|blue|green|pink|yellow|orange|grey|gray|purple|gold|silver|brown|beige|navy|noir)\\b`, "gi");
      newQ = newQ.replace(colorsPattern, "").trim();
    } else if (filterType === "priceLimit") {
      newQ = newQ.replace(/\b(?:under|below|less than|max|budget)\s*(?:rs\.?|inr|₹)?\s*\d+[\d,]*\b/gi, "").trim();
      newQ = newQ.replace(/(?:rs\.?|inr|₹)\s*\d+[\d,]*\b/gi, "").trim();
    }

    navigate({
      to: "/categories",
      search: (prev: any) => ({ ...prev, q: newQ || undefined }),
      replace: true,
    });
  };

  const clearAllFilters = () => {
    setStyleInput("");
    setIsInStockOnly(false);
    navigate({ to: "/categories", search: () => ({}), replace: true });
  };

  // Active filter tags array
  const activeChips: { label: string; type: string }[] = [];
  if (genderFilter !== "All") activeChips.push({ label: `Gender: ${genderFilter}`, type: "gender" });
  if (categoryFilter !== "All") activeChips.push({ label: `Category: ${categoryFilter}`, type: "category" });
  if (sizeFilter) activeChips.push({ label: `Size: ${sizeFilter}`, type: "size" });
  if (colorFilter) activeChips.push({ label: `Color: ${colorFilter}`, type: "color" });
  if (priceLimitFilter !== null) activeChips.push({ label: `Price: Under ₹${priceLimitFilter.toLocaleString()}`, type: "priceLimit" });
  if (tagFilter) activeChips.push({ label: `Tag: ${tagFilter}`, type: "tag" });
  if (brandFilter) activeChips.push({ label: `Brand: ${brandFilter}`, type: "brand" });
  if (searchParams.bucketId) {
    activeChips.push({ label: `Collection: ${activeBucket ? activeBucket.name : "Custom Edit"}`, type: "bucketId" });
  }

  return (
    <div className="space-y-8 pb-16 public-layout">
      {showCollectionsGrid && unhiddenBuckets.length > 0 ? (
        <CollectionsShowroom
          collections={unhiddenBuckets}
          products={products}
          renderFallback={(ids) => (
            <div className="px-4 sm:px-6 lg:px-16 py-10 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-3 sm:gap-x-4 gap-y-8 items-start">
              {products.filter((p) => ids.includes(p.id)).map((p) => (
                <ProductCard
                  key={p.id}
                  p={p}
                  toggleShopWishlist={toggleShopWishlist}
                  addToShopCart={addToShopCart}
                  wishlist={userWishlist}
                />
              ))}
            </div>
          )}
        />
      ) : (
      <header className="mt-4 px-6 lg:px-12 py-8 lg:py-10 border border-white/10 bg-white/5 rounded-3xl mx-4 lg:mx-8 relative overflow-hidden grain shadow-[0_4px_30px_rgba(0,0,0,0.1)]">
        <div className="absolute inset-0 bg-gradient-to-br from-accent/10 via-transparent to-transparent opacity-60 pointer-events-none" />
        <FadeUp><p className="editorial-eyebrow text-accent flex items-center gap-1.5"><Crown className="w-3.5 h-3.5 text-accent" /> {pageEyebrow}</p></FadeUp>
        <FadeUp delay={0.1}><h1 className="mt-3 text-balance font-serif text-4xl lg:text-6xl text-foreground font-bold leading-[1.05]">{pageTitle}</h1></FadeUp>
        <FadeUp delay={0.2}>
          <p className="mt-4 max-w-xl text-muted-foreground text-sm">
            {showCollectionsGrid
              ? "Explore our curated collections of luxury outfits and select sets."
              : "Describe what you want in your own words, or pick a category below."}
          </p>
        </FadeUp>
        
        {/* Style Your Fashion Search Bar */}
        {!showCollectionsGrid && (
          <div className="relative w-full max-w-2xl mt-6">
            <input
              type="search"
              aria-label="Describe what you are looking for"
              placeholder="Men's shirts under 20000"
              value={styleInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full bg-white/10 border border-white/20 focus:border-accent pl-12 pr-6 py-4 rounded-full text-xs outline-none transition-all placeholder:text-muted-foreground/60 text-foreground shadow-lg"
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
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground mr-2 font-bold">Active Curation:</span>
          {activeChips.map((chip, idx) => (
            <div key={idx} className="flex items-center gap-1.5 bg-accent/10 border border-accent/35 text-accent rounded-full py-1.5 px-3 text-[10px] uppercase tracking-wider font-bold shadow-sm">
              <span>{chip.label}</span>
              <button aria-label={`Remove ${chip.label}`} onClick={() => clearFilter(chip.type)} className="p-0.5 rounded-full hover:bg-accent/25 transition-all text-accent cursor-pointer">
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
              {availableCategories.map((cat) => {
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

            <div className="flex w-full flex-wrap items-center gap-3">
              {/* Gender Filters */}
              <div className="flex items-center gap-1 bg-white/5 border border-white/10 p-1 rounded-full text-[10px] uppercase font-bold tracking-wider">
                {["All", "Women", "Men", "Unisex"].map((g) => {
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
              </div>

              <button
                type="button"
                aria-pressed={isInStockOnly}
                onClick={() => setIsInStockOnly((current) => !current)}
                className={cn(
                  "min-h-10 rounded-full border px-4 text-xs font-semibold transition-colors duration-200 cursor-pointer",
                  isInStockOnly
                    ? "border-gold/50 bg-gold/15 text-gold"
                    : "border-white/10 text-muted-foreground hover:text-foreground",
                )}
              >
                In stock only
              </button>

              <label className="relative flex min-h-10 items-center rounded-full border border-white/10 text-xs font-semibold sm:ml-auto">
                <span className="sr-only">Sort pieces</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortId)}
                  className="min-h-10 cursor-pointer appearance-none rounded-full bg-transparent pl-4 pr-9 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-gold [&>option]:bg-background [&>option]:text-foreground"
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-muted-foreground" />
              </label>

              <span aria-live="polite" className="text-xs text-muted-foreground [font-variant-numeric:tabular-nums]">
                {visibleProducts.length} {visibleProducts.length === 1 ? "piece" : "pieces"}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Main Content Area: Collections Grid OR New Arrivals Multi-Row View OR Standard Product Grid */}
      {showCollectionsGrid ? (
        unhiddenBuckets.length === 0 && (
          <p className="mx-4 rounded-3xl border border-white/10 bg-white/5 px-6 py-24 text-center text-sm text-muted-foreground lg:mx-16">
            No collections are currently published.
          </p>
        )
      ) : (
        <div className="space-y-12 px-4 py-6 sm:px-6 lg:px-16">
          {visibleProducts.length === 0 ? (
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
