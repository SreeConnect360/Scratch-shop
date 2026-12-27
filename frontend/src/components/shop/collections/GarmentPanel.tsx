import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowUpRight, ChevronLeft, ChevronRight, Heart, X } from "@/components/icons";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { usePortal } from "@/lib/portal-state";
import { cn } from "@/lib/utils";
import { useShopNotification } from "@/routes/_shop";
import type { RailProduct } from "./rail-products";

export type GarmentSide = "front" | "reverse";

interface GarmentPanelProps {
  product: RailProduct;
  position: number;
  total: number;
  side: GarmentSide;
  onSideChange: (side: GarmentSide) => void;
  onStep: (direction: -1 | 1) => void;
  onClose: () => void;
}

const twoDigits = (value: number) => String(value).padStart(2, "0");

const iconButton =
  "grid h-10 w-10 place-items-center rounded-full border border-border text-muted-foreground transition-colors duration-200 hover:border-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer";

export function GarmentPanel({
  product,
  position,
  total,
  side,
  onSideChange,
  onStep,
  onClose,
}: GarmentPanelProps) {
  const { state, addToShopCart, removeFromShopCart, toggleShopWishlist } = usePortal();
  const { triggerPopup } = useShopNotification();
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);

  const userId = state.user?.id;
  const isFavorite = !!userId && (state.shopWishlist[userId] || []).includes(product.id);
  const hasSizes = product.sizes.length > 0;
  const soldOut = hasSizes && !product.sizes.some((size) => size.available);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  /** Adds the chosen size to the bag. Returns the size, or null when nothing was added. */
  const addSelected = (): string | null => {
    if (!selectedSize) {
      toast.error("Please select a size.");
      return null;
    }
    const item = {
      productId: product.id,
      name: product.name,
      house: product.house,
      price: product.price,
      image: product.image,
      selectedSize,
      qty: 1,
    };
    // Signed-out shoppers get the shared "please sign in" message from here.
    addToShopCart(item);
    if (!userId) return null;
    triggerPopup(
      `${product.name} (${selectedSize}) added to bag!`,
      () => removeFromShopCart(product.id, selectedSize),
      `${product.name} (${selectedSize}) removed from bag.`,
      () => addToShopCart(item),
      `${product.name} (${selectedSize}) added to bag!`,
    );
    return selectedSize;
  };

  const handleBuyNow = () => {
    const size = addSelected();
    if (!size) return;
    navigate({ to: "/cart", search: { buyNow: "true", productId: product.slug, size } as any });
  };

  const handleWishlist = () => {
    if (!userId) {
      toast.error("Please login to manage your wishlist.");
      return;
    }
    const toggle = () => toggleShopWishlist(userId, product.id);
    const added = `${product.name} added to wishlist!`;
    const removed = `${product.name} removed from wishlist.`;
    toggle();
    triggerPopup(
      isFavorite ? removed : added,
      toggle,
      isFavorite ? added : removed,
      toggle,
      isFavorite ? removed : added,
    );
  };

  return (
    <section
      aria-label={product.name}
      className="mx-auto w-full max-w-sm animate-in fade-in slide-in-from-bottom-3 duration-500"
    >
      <div className="flex items-center justify-between">
        <p className="text-xs tabular-nums tracking-widest text-muted-foreground">
          <span className="text-foreground">{twoDigits(position)}</span> / {twoDigits(total)}
        </p>
        <div className="flex gap-2">
          {total > 1 && (
            <>
              <button
                type="button"
                className={iconButton}
                onClick={() => onStep(-1)}
                aria-label="Previous piece"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                className={iconButton}
                onClick={() => onStep(1)}
                aria-label="Next piece"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            type="button"
            className={iconButton}
            onClick={onClose}
            aria-label="Back to the rail"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {product.house && (
        <p className="editorial-eyebrow mt-7 text-[var(--accent-rose)]">{product.house}</p>
      )}
      <h2
        ref={heading}
        tabIndex={-1}
        className="mt-2 font-serif text-3xl font-bold leading-tight text-foreground outline-none lg:text-4xl"
      >
        {product.name}
      </h2>
      <p className="mt-3 flex items-baseline gap-3 text-lg tabular-nums text-foreground">
        {product.price}
        {product.originalPrice && (
          <span className="text-sm text-muted-foreground line-through">
            {product.originalPrice}
          </span>
        )}
      </p>

      {product.reverseImage && (
        <div
          className="mt-6 flex gap-6 border-b border-border"
          role="group"
          aria-label="Side shown"
        >
          {(["front", "reverse"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={side === option}
              onClick={() => onSideChange(option)}
              className={cn(
                "-mb-px border-b-2 pb-2.5 pt-1 text-sm capitalize transition-colors duration-200 cursor-pointer",
                side === option
                  ? "border-accent text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {option}
            </button>
          ))}
        </div>
      )}

      {hasSizes && (
        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Size">
          {product.sizes.map(({ name: size, available }) => {
            const chosen = selectedSize === size;
            return (
              <button
                key={size}
                type="button"
                disabled={!available}
                aria-pressed={chosen}
                aria-label={available ? `Size ${size}` : `Size ${size}, sold out`}
                onClick={() => setSelectedSize(size)}
                className={cn(
                  "h-11 min-w-11 rounded-full border px-3 text-xs font-semibold transition-colors duration-200",
                  chosen
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-foreground hover:border-accent",
                  available ? "cursor-pointer" : "cursor-not-allowed line-through opacity-35",
                )}
              >
                {size}
              </button>
            );
          })}
        </div>
      )}

      {!hasSizes && (
        <p className="mt-6 text-sm text-muted-foreground">
          Sizes for this piece are not listed yet. Open the product for details.
        </p>
      )}

      <div className="mt-6 flex gap-2">
        {hasSizes ? (
          <button
            type="button"
            disabled={soldOut}
            onClick={addSelected}
            className="h-12 flex-1 rounded-full bg-foreground text-sm font-semibold text-background transition-colors duration-200 hover:bg-accent hover:text-accent-foreground active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            {soldOut ? "Sold out" : "Add to cart"}
          </button>
        ) : (
          <Link
            to="/product/$productId"
            params={{ productId: product.slug }}
            className="grid h-12 flex-1 place-items-center rounded-full bg-foreground text-sm font-semibold text-background transition-colors duration-200 hover:bg-accent hover:text-accent-foreground"
          >
            View product
          </Link>
        )}
        <button
          type="button"
          onClick={handleWishlist}
          aria-pressed={isFavorite}
          aria-label={isFavorite ? "Remove from wishlist" : "Add to wishlist"}
          className={cn(
            iconButton,
            "h-12 w-12 shrink-0",
            isFavorite && "border-accent text-accent",
          )}
        >
          <Heart className={cn("h-4 w-4", isFavorite && "fill-current")} />
        </button>
      </div>
      {hasSizes && !soldOut && (
        <button
          type="button"
          onClick={handleBuyNow}
          className="mt-2 h-12 w-full rounded-full border border-border text-sm font-semibold text-foreground transition-colors duration-200 hover:border-accent active:scale-[0.98] cursor-pointer"
        >
          Buy now
        </button>
      )}

      {hasSizes && (
        <Link
          to="/product/$productId"
          params={{ productId: product.slug }}
          className="group mt-6 flex items-center justify-between border-t border-border pt-4 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          View product
          <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      )}
    </section>
  );
}
