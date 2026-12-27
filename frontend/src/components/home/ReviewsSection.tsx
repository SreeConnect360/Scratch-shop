import { Link } from "@tanstack/react-router";
import { Star } from "@/components/icons";
import type { Product } from "@/lib/data";
import { CARD_WIDTHS, getSizedImage } from "@/lib/image-size";
import { getProductSlug } from "@/lib/slug";
import { cn } from "@/lib/utils";
import { SectionHeading } from "@/components/shop/SectionHeading";
import { Rail } from "./Rail";

export interface FeaturedReview {
  id: string;
  productId: string;
  rating?: number;
  comment?: string;
  userName?: string;
}

const MAX_STARS = 5;
const FEW_REVIEWS = 2;

/** Customer words, each beside the piece it is about. */
export function ReviewsSection({ title, reviews, products }: { title: string; reviews: FeaturedReview[]; products: Product[] }) {
  if (reviews.length <= FEW_REVIEWS) {
    return (
      <div className="space-y-5">
        <SectionHeading eyebrow="From customers" title={title} />
        <div className={cn("grid gap-5", reviews.length > 1 && "md:grid-cols-2")}>
          {reviews.map((review) => (
            <ReviewCard key={review.id} review={review} product={products.find((product) => product.id === review.productId)} isWide />
          ))}
        </div>
      </div>
    );
  }
  return (
    <Rail eyebrow="From customers" title={title}>
      {reviews.map((review) => (
        <ReviewCard key={review.id} review={review} product={products.find((product) => product.id === review.productId)} />
      ))}
    </Rail>
  );
}

function ReviewCard({ review, product, isWide = false }: { review: FeaturedReview; product?: Product; isWide?: boolean }) {
  const stars = Math.min(MAX_STARS, Math.max(0, Math.round(Number(review.rating) || 0)));
  return (
    <figure className={cn(
        "flex flex-col justify-between gap-3 rounded-2xl border border-border-subtle p-4 sm:gap-5 sm:rounded-3xl sm:p-6",
        isWide ? "sm:p-8" : "w-[72vw] max-w-[420px] shrink-0 snap-start sm:w-[400px]",
      )}>
      <div className="space-y-3">
        <div role="img" aria-label={`${stars} out of ${MAX_STARS} stars`} className="flex gap-1 text-gold">
          {Array.from({ length: stars }, (_, index) => (
            <Star key={index} size={15} fill="currentColor" aria-hidden="true" />
          ))}
        </div>
        <blockquote className={cn("line-clamp-4 text-balance font-serif leading-snug", isWide ? "text-lg sm:text-3xl" : "text-base sm:text-lg")}>{review.comment}</blockquote>
      </div>
      <figcaption className="flex items-center gap-3 border-t border-border-subtle pt-3">
        {product && <img src={getSizedImage(product.image, CARD_WIDTHS[0])} alt="" loading="lazy" className="h-14 w-11 shrink-0 rounded-lg object-cover" />}
        <span className="min-w-0 text-sm">
          <span className="block font-semibold">{review.userName || "ReeVibes customer"}</span>
          {product && (
            <Link to="/product/$productId" params={{ productId: getProductSlug(product) }} className="block truncate text-muted-foreground transition-colors hover:text-accent">
              {product.name}
            </Link>
          )}
        </span>
      </figcaption>
    </figure>
  );
}
