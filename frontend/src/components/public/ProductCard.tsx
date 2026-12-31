import { springs } from "@/lib/motion";
import { useState, useRef, useCallback, useContext, useMemo, memo, useEffect } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Heart, ShoppingBag, ChevronLeft, ChevronRight, Star } from "@/components/icons";
import { motion } from "framer-motion";
import { usePortal } from "@/lib/portal-state";
import { toast } from "sonner";
import { getProductPricing } from "@/lib/product-pricing";
import { getProductRating } from "@/lib/product-rating";
import { getSizeStock, isSoldOut } from "@/lib/size-stock";
import { SmartImage } from "@/components/shop/SmartImage";
import { CARD_SIZES, CARD_WIDTHS } from "@/lib/image-size";
import { cn, isDesktopPointer, prefersReducedMotion } from "@/lib/utils";
import { getProductSlug } from "@/lib/slug";
import { confirmWishlistRemoval } from "@/lib/confirm";
import { describePhoto } from "@/lib/seo";
import { QuickAddContext } from "@/lib/quick-add-context";

export interface ProductCardProps {
  p: any;
  toggleShopWishlist: (uid: string, pid: string) => void;
  addToShopCart: (p: any) => void;
  wishlist: string[] | undefined;
  discountPercent?: number;
  stockWarningText?: string;
  /** "default" = vertical card (image top, details bottom — homepage style)
   *  "horizontal" = image left, details right (search desktop style) */
  variant?: "default" | "horizontal";
}

/**
 * Renders a product title that smoothly scrolls right-to-left in a continuous loop
 * on hover IF AND ONLY IF the title is long (overflows container width).
 * Short titles remain static without scrolling.
 */
function HoverMarqueeTitle({
  title,
  className = "",
}: {
  title: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const checkOverflow = useCallback(() => {
    if (containerRef.current && textRef.current) {
      const containerWidth = containerRef.current.clientWidth;
      const textWidth = textRef.current.scrollWidth;
      setIsOverflowing(textWidth > containerWidth + 2);
    }
  }, []);

  useEffect(() => {
    checkOverflow();
    window.addEventListener("resize", checkOverflow);
    return () => window.removeEventListener("resize", checkOverflow);
  }, [checkOverflow, title]);

  const duration = useMemo(() => {
    return Math.max(4, Math.min(12, title.length * 0.3));
  }, [title]);

  return (
    <div
      ref={containerRef}
      className="relative overflow-hidden w-full select-none"
      onMouseEnter={() => {
        checkOverflow();
        setIsHovered(true);
      }}
      onMouseLeave={() => setIsHovered(false)}
    >
      {isOverflowing && isHovered ? (
        <div
          className="flex whitespace-nowrap will-change-transform"
          style={{
            animation: `marquee ${duration}s linear infinite`,
            width: "max-content",
          }}
        >
          <span className={cn(className, "pr-8 inline-block")}>{title}</span>
          <span className={cn(className, "pr-8 inline-block")}>{title}</span>
        </div>
      ) : (
        <span
          ref={textRef}
          className={cn("block truncate", className)}
        >
          {title}
        </span>
      )}
    </div>
  );
}

export const ProductCard = memo(function ProductCard({
  p,
  toggleShopWishlist,
  wishlist,
  discountPercent,
  stockWarningText,
  variant = "default",
}: ProductCardProps) {
  const { state } = usePortal();
  const navigate = useNavigate();
  const userId = state.user?.id;

  // Global Product Source of Truth: Resolve live product state by ID
  const liveProduct = state.products?.find((pr: any) => pr.id === p.id) || p;
  const targetProduct = { ...p, ...liveProduct };
  p = targetProduct;

  const isFavorite = wishlist ? wishlist.includes(targetProduct.id) : false;
  const quickAdd = useContext(QuickAddContext);

  const rawGallery = (targetProduct.images && Array.isArray(targetProduct.images) && targetProduct.images.length > 0)
    ? targetProduct.images
    : (targetProduct.image ? [targetProduct.image] : (targetProduct.img ? [targetProduct.img] : []));
  const fallbackImg = "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&h=1200&q=80";
  const gallery = rawGallery.length > 0 ? rawGallery : [fallbackImg];
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [isTitleHovered, setIsTitleHovered] = useState(false);

  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  const handleMove = useCallback((e: React.MouseEvent) => {
    const el = ref.current;
    if (!el || !isDesktopPointer() || prefersReducedMotion()) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty("--mx", `${px * 100}%`);
      el.style.setProperty("--my", `${py * 100}%`);
      el.style.transform = `perspective(900px) rotateX(${(0.5 - py) * 6}deg) rotateY(${(px - 0.5) * 6}deg) translateY(-6px)`;
    });
  }, []);

  const handleLeave = useCallback(() => {
    cancelAnimationFrame(frame.current);
    if (ref.current) {
      ref.current.style.transform = "perspective(900px) rotateX(0) rotateY(0) translateY(0)";
    }
  }, []);

  const handleWishlistClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!userId) {
      toast.error("Please login to manage your wishlist.");
      return;
    }
    if (isFavorite && !(await confirmWishlistRemoval(p.name))) return;
    toggleShopWishlist(userId, p.id);
  };

  const handleAddToCartClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (soldOut) {
      navigate({ to: "/product/$productId", params: { productId: getProductSlug(p) } });
      return;
    }
    if (quickAdd) {
      const productToAdd = {
        ...p,
        price,
      };
      quickAdd.openQuickAdd(productToAdd);
    }
  };

  const { price, originalPrice, percentOff } = getProductPricing(p, discountPercent);
  const showsDrop = percentOff > 0 && p.showCardDiscount !== false;
  const rating = getProductRating(p, state.productReviews?.[p.id]);
  const soldOut = isSoldOut(p);
  const sizeNames = getSizeStock(p).filter(({ units }) => units > 0).map(({ size }) => size);

  /* ─────────────────── HORIZONTAL VARIANT (search desktop) ─────────────────── */
  if (variant === "horizontal") {
    const productDesc = p.description || p.shortDescription || p.tagline || "";

    return (
      <div
        ref={ref}
        onMouseMove={handleMove}
      onMouseLeave={handleLeave}
        className="group glass glass-reflect glass-edge relative flex flex-col md:flex-row md:h-48 overflow-hidden rounded-2xl md:rounded-3xl transition-[transform,box-shadow] duration-500 ease-out will-change-transform hover:shadow-[var(--glass-shadow-hover)] cursor-pointer"
        style={{ transformStyle: "preserve-3d" }}
      >
        {/* image — left side on desktop */}
        <div className="relative w-full md:w-44 lg:w-48 h-48 md:h-full shrink-0 overflow-hidden bg-charcoal/5">
          <Link to="/product/$productId" params={{ productId: getProductSlug(p) }} className="block w-full h-full">
            <SmartImage
              src={gallery[activeImgIdx]}
              alt={describePhoto(p)}
              widths={CARD_WIDTHS}
              sizes={CARD_SIZES}
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            />
          </Link>
          <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-t from-black/35 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100 md:block" />

          {stockWarningText && (
            <span className="glass absolute bottom-2.5 left-2.5 rounded-full bg-amber-500/20 border border-amber-500/35 px-2 py-0.5 text-[8px] uppercase tracking-[0.1em] font-bold text-amber-300 z-10">
              {stockWarningText}
            </span>
          )}

          {/* Carousel Toggles */}
          {gallery.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous photo"
              onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setActiveImgIdx((prev) => (prev === 0 ? gallery.length - 1 : prev - 1));
                }}
                className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-accent hover:text-obsidian text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity z-20 duration-200"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                aria-label="Next photo"
              onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setActiveImgIdx((prev) => (prev === gallery.length - 1 ? 0 : prev + 1));
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-accent hover:text-obsidian text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity z-20 duration-200"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        {/* details — right side on desktop */}
        <div className="relative z-[2] flex flex-1 flex-col justify-between p-3.5 sm:p-4 md:px-5 md:py-3.5 bg-white/50 dark:bg-black/25 min-w-0">
          <div>
            <Link
              draggable={false}
              to="/product/$productId"
              params={{ productId: getProductSlug(p) }}
              className="hover:text-accent transition-colors block min-w-0"
              onMouseEnter={() => setIsTitleHovered(true)}
              onMouseLeave={() => setIsTitleHovered(false)}
            >
              <h3 className="text-sm sm:text-base md:text-lg text-ink font-sans font-semibold leading-tight">
                <HoverMarqueeTitle title={p.name} />
              </h3>
            </Link>

            {/* Rating & Badges */}
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              {rating && (
              <p className="flex items-center gap-1 text-[11px] text-ink-muted font-medium">
                <Star size={11} className="fill-gold text-gold" aria-hidden="true" />
                {rating.score.toFixed(1)}
              </p>
            )}

              {(p.house || p.brand) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    navigate({ to: "/categories", search: { brand: p.house || p.brand } as any });
                  }}
                  className="text-[9px] uppercase tracking-wider bg-foreground/5 hover:bg-gold/15 border border-foreground/10 hover:border-gold/30 px-2 py-0.5 rounded-full text-muted-foreground hover:text-gold transition-colors font-medium cursor-pointer"
                >
                  {p.house || p.brand}
                </button>
              )}
              {p.gender && (
                <span className="text-[9px] uppercase tracking-wider bg-foreground/5 border border-foreground/10 px-2 py-0.5 rounded-full text-muted-foreground font-medium">
                  {p.gender}
                </span>
              )}
              {p.category && (
                <span className="text-[9px] uppercase tracking-wider bg-foreground/5 border border-foreground/10 px-2 py-0.5 rounded-full text-muted-foreground font-medium">
                  {p.category}
                </span>
              )}
            </div>

            {/* Product Description */}
            {productDesc && (
              <p className="mt-2 text-xs text-muted-foreground line-clamp-2 leading-relaxed font-sans">
                {productDesc}
              </p>
            )}

            {/* Sizes Row */}
            <div
              className="transition-all duration-300 ease-in-out overflow-hidden"
              style={{
                maxHeight: isTitleHovered && sizeNames.length > 0 ? "20px" : "0px",
                opacity: isTitleHovered ? 1 : 0,
                marginTop: isTitleHovered ? "4px" : "0px",
              }}
            >
              <div className="flex items-center gap-1.5 w-full">
                <span className="text-[9px] uppercase tracking-widest text-muted-foreground shrink-0 font-bold">Sizes:</span>
                <div className="overflow-hidden w-full relative">
                  <div
                    className="flex gap-1"
                    style={
                      isTitleHovered && sizeNames.length > 3
                        ? { animation: 'marquee-pingpong 4s ease-in-out infinite alternate', animationDelay: '1s', width: 'max-content' }
                        : { width: 'max-content' }
                    }
                  >
                    {sizeNames.map((sz: string, idx: number) => (
                      <span key={sz + "-" + idx} className="text-[9px] font-bold bg-white/10 px-1.5 py-0.5 rounded border border-white/5 text-foreground whitespace-nowrap">
                        {sz}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Price + Actions Row */}
          <div className="flex items-center justify-between gap-3 mt-auto pt-2 border-t border-foreground/5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm sm:text-base md:text-lg text-gold font-bold">
                {price}
              </span>
              {originalPrice && (
                <span className="text-[10px] sm:text-xs text-ink-muted line-through">
                  {originalPrice}
                </span>
              )}
              {showsDrop && (
                <span className="text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"><span aria-hidden="true">↓</span>{percentOff}%<span className="sr-only"> off</span></span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Wishlist button moved to the left side of Add to Bag */}
              <motion.button
                type="button"
                onClick={handleWishlistClick}
          aria-label={isFavorite ? `Remove ${p.name} from wishlist` : `Add ${p.name} to wishlist`}
          aria-pressed={isFavorite}
                whileTap={{ scale: 0.85 }}
                className={cn(
                  "flex h-8 w-8 md:h-9 md:w-9 items-center justify-center rounded-full border border-foreground/15 bg-white/40 dark:bg-white/5 text-foreground transition-all duration-200 hover:bg-gold/10 hover:border-gold/40 hover:text-gold cursor-pointer",
                  isFavorite && "border-gold/50 bg-gold/15 text-gold"
                )}
                title={isFavorite ? "Remove from wishlist" : "Add to wishlist"}
              >
                <motion.span
                  key={String(isFavorite)}
                  initial={{ scale: 0.5 }}
                  animate={{ scale: 1 }}
                  transition={springs.bouncy}
                  className="flex"
                >
                  <Heart
                    size={15}
                    strokeWidth={1.8}
                    className={cn(
                      "transition-colors duration-300",
                      isFavorite ? "fill-gold text-gold" : "text-foreground"
                    )}
                  />
                </motion.span>
              </motion.button>

              <button
                type="button"
                onClick={handleAddToCartClick}
                className="flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-br from-gold-soft via-gold to-gold-deep px-3.5 py-1.5 md:px-4 md:py-2 text-[9px] md:text-[10px] font-semibold tracking-[0.14em] uppercase text-obsidian transition-[box-shadow,filter,transform] duration-300 hover:brightness-105 cursor-pointer"
              >
                <ShoppingBag size={12} strokeWidth={2} />
                {soldOut ? "View details" : "Add to Bag"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ────────────────────── DEFAULT VARIANT (vertical card) ───────────────────── */
  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className="group glass glass-reflect glass-edge relative flex h-full flex-col overflow-hidden rounded-xl md:rounded-3xl transition-[transform,box-shadow] duration-500 ease-out will-change-transform hover:shadow-[var(--glass-shadow-hover)] cursor-pointer"
      style={{ transformStyle: "preserve-3d" }}
    >
      {/* image */}
      <div className="relative aspect-[4/5] shrink-0 overflow-hidden bg-charcoal/5 md:aspect-[3/4]">
        <Link to="/product/$productId" params={{ productId: getProductSlug(p) }} className="block w-full h-full">
          <SmartImage
            src={gallery[activeImgIdx]}
            alt={describePhoto(p)}
            widths={CARD_WIDTHS}
            sizes={CARD_SIZES}
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
        </Link>
        <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-t from-black/35 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100 md:block" />

        {stockWarningText && (
          <span className="absolute left-1.5 top-1.5 z-10 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-black md:left-3 md:top-3 md:px-2.5 md:py-1 md:text-[11px]">
            {stockWarningText}
          </span>
        )}

        {rating && (
          <span className="pointer-events-none absolute bottom-1.5 left-1.5 z-10 flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white transition-opacity duration-300 md:bottom-3 md:left-3 md:px-2.5 md:py-1 md:text-xs md:group-focus-within:opacity-0 md:group-hover:opacity-0">
            <Star size={11} className="fill-gold text-gold" aria-hidden="true" />
            <span className="sr-only">Rated</span> {rating.score.toFixed(1)}
          </span>
        )}

        {/* Carousel Toggles */}
        {gallery.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveImgIdx((prev) => (prev === 0 ? gallery.length - 1 : prev - 1));
              }}
              className="absolute left-3 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-accent hover:text-obsidian text-white p-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity z-20 duration-200"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveImgIdx((prev) => (prev === gallery.length - 1 ? 0 : prev + 1));
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-accent hover:text-obsidian text-white p-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity z-20 duration-200"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </>
        )}

        {/* wishlist */}
        <motion.button
          type="button"
          onClick={handleWishlistClick}
          aria-label={isFavorite ? `Remove ${p.name} from wishlist` : `Add ${p.name} to wishlist`}
          aria-pressed={isFavorite}
          whileTap={{ scale: 0.8 }}
          className={cn(
            "glass glass-strong absolute right-1.5 top-1.5 z-30 flex h-8 w-8 items-center justify-center rounded-full transition-shadow duration-300 md:right-3 md:top-3 md:h-11 md:w-11 cursor-pointer",
          )}
        >
          <motion.span
            key={String(isFavorite)}
            initial={{ scale: 0.4 }}
            animate={{ scale: 1 }}
            transition={springs.bouncy}
            className="flex"
          >
            <Heart
              size={15}
              strokeWidth={1.8}
              className={cn(
                "transition-colors duration-300",
                isFavorite ? "fill-gold text-gold" : "text-ink"
              )}
            />
          </motion.span>
        </motion.button>

        {/* Phones have no hover, so the bag button is always there, as an icon */}
        <button
          type="button"
          onClick={handleAddToCartClick}
          aria-label={soldOut ? `View ${p.name}` : `Add ${p.name} to bag`}
          className="absolute bottom-1.5 right-1.5 z-20 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-gold text-obsidian md:hidden"
        >
          {soldOut ? <ChevronRight size={17} /> : <ShoppingBag size={16} />}
        </button>

        {/* Add to Bag slides up - desktop only */}
        <div className="absolute inset-x-3 bottom-3 z-10 hidden translate-y-[130%] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0 group-focus-within:translate-y-0 md:block">
          <button
            type="button"
            onClick={handleAddToCartClick}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-gold-soft via-gold to-gold-deep py-2.5 text-[11px] font-semibold tracking-[0.2em] uppercase text-obsidian transition-[box-shadow,filter,transform] duration-300 hover:brightness-105 cursor-pointer"
          >
            <ShoppingBag size={14} strokeWidth={2} />
            {soldOut ? "View details" : "Add to Bag"}
          </button>
        </div>
      </div>

      {/* details */}
      <div className="relative z-[2] flex flex-1 flex-col gap-1 p-2 md:gap-2 md:p-4 bg-white dark:bg-black/25">
        <div className="flex flex-col gap-1">
          <div className="min-w-0">
            {(p.house || p.brand) && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  navigate({ to: "/categories", search: { brand: p.house || p.brand } as any });
                }}
                className="text-[9px] uppercase tracking-wider text-muted-foreground hover:text-gold hover:underline transition-colors font-semibold mb-0.5 block truncate max-w-full text-left cursor-pointer"
              >
                {p.house || p.brand}
              </button>
            )}
            <Link
              draggable={false}
              to="/product/$productId"
              params={{ productId: getProductSlug(p) }}
              className="hover:text-accent transition-colors block min-w-0"
              onMouseEnter={() => setIsTitleHovered(true)}
              onMouseLeave={() => setIsTitleHovered(false)}
            >
              <h3 className="text-xs text-ink md:text-[15px] font-sans font-medium leading-tight">
                <HoverMarqueeTitle title={p.name} />
              </h3>
            </Link>
          </div>
          <p className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
            <span className="text-[13px] font-bold text-gold md:text-[15px]">{price}</span>
            {originalPrice && <s className="text-[11px] text-ink-muted md:text-xs">{originalPrice}</s>}
            {showsDrop && <span className="text-[11px] font-semibold text-emerald-600 md:text-xs dark:text-emerald-400"><span aria-hidden="true">↓</span>{percentOff}%<span className="sr-only"> off</span></span>}
          </p>
        </div>

        {/* Sizes Row */}
        <div
          className="transition-[max-height,opacity,margin] duration-300 ease-out overflow-hidden"
          style={{
            maxHeight: isTitleHovered && sizeNames.length > 0 ? "24px" : "0px",
            opacity: isTitleHovered ? 1 : 0,
            marginTop: isTitleHovered ? "4px" : "0px",
          }}
        >
          <div className="flex items-center gap-1.5 w-full">
            <span className="text-[9px] uppercase tracking-widest text-muted-foreground shrink-0 font-bold">Sizes:</span>
            <div className="overflow-hidden w-full relative">
              <style>{`
                @keyframes marquee-pingpong {
                  0%, 15% { transform: translateX(0%); }
                  85%, 100% { transform: translateX(-45%); }
                }
              `}</style>
              <div
                className="flex gap-1.5"
                style={
                  isTitleHovered && sizeNames.length > 3
                    ? { animation: 'marquee-pingpong 4s ease-in-out infinite alternate', animationDelay: '1s', width: 'max-content' }
                    : { width: 'max-content' }
                }
              >
                {sizeNames.map((sz: string, idx: number) => (
                  <span key={sz + "-" + idx} className="text-[9px] font-bold bg-white/10 px-2 py-0.5 rounded border border-white/5 text-foreground whitespace-nowrap">
                    {sz}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
