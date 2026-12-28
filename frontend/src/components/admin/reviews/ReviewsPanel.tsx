import { CustomerPhoto } from "@/components/shop/CustomerPhoto";
import { useState } from "react";
import { Star } from "lucide-react";
import { AdminCard, StatusChip } from "@/components/layout/AdminCommon";
import type { Product } from "@/lib/data";
import type { ProductReview } from "@/lib/portal-state";
import { getProductSlug } from "@/lib/slug";
import { ConfirmDialog } from "../ConfirmDialog";
import { ActionButton, SearchBox, StageTabs, useAction } from "../fulfillment/shared";

type Review = ProductReview & { productId: string };
type Filter = "all" | "shown" | "hidden";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "shown", label: "In the shop" },
  { id: "hidden", label: "Hidden" },
] as const satisfies readonly { id: Filter; label: string }[];
const MAX_STARS = 5;

interface ReviewsPanelProps {
  productReviews: Record<string, ProductReview[]>;
  products: Product[];
  moderateReview: (productId: string, reviewId: string, action: "approve" | "hide") => Promise<void>;
  deleteReview: (productId: string, reviewId: string) => Promise<void>;
  onOpenCustomer: (userId: string) => void;
}

const isShown = (review: Review) => !review.status || review.status === "Approved";

export function ReviewsPanel({ productReviews, products, moderateReview, deleteReview, onOpenCustomer }: ReviewsPanelProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState<Review | null>(null);
  const { busy, run } = useAction();

  const all: Review[] = Object.entries(productReviews).flatMap(([productId, list]) =>
    (list ?? []).map((review) => ({ ...review, productId: (review as Partial<Review>).productId || productId })),
  );
  const byFilter: Record<Filter, Review[]> = { all, shown: all.filter(isShown), hidden: all.filter((review) => !isShown(review)) };
  const getProduct = (review: Review) => products.find(({ id }) => id === review.productId);
  const query = search.trim().toLowerCase();
  const visible = byFilter[filter].filter((review) =>
    [review.userName, review.userEmail, review.orderId, review.comment, review.productName, getProduct(review)?.name]
      .some((text) => String(text ?? "").toLowerCase().includes(query)),
  );
  const average = all.length > 0 ? all.reduce((sum, { rating }) => sum + (Number(rating) || 0), 0) / all.length : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchBox label="Search by customer, product or order" value={search} onChange={setSearch} />
        {average !== null && <p className="text-sm text-muted-foreground">Average rating <span className="tabular-nums text-foreground">{average.toFixed(1)}</span> from {all.length} {all.length === 1 ? "review" : "reviews"}</p>}
      </div>
      <StageTabs label="Filter reviews" stages={FILTERS} counts={{ all: all.length, shown: byFilter.shown.length, hidden: byFilter.hidden.length }} active={filter} onSelect={setFilter} />

      <AdminCard className="p-0! overflow-hidden">
        {visible.length === 0 && (
          <p className="px-4 py-12 text-center text-sm text-muted-foreground">
            {all.length === 0 ? "No reviews yet. Customers can leave one after their order is delivered." : "No reviews match."}
          </p>
        )}
        <ul className="divide-y divide-border-subtle">
          {visible.map((review) => {
            const product = getProduct(review);
            const image = product?.image || review.productImage;
            return (
              <li key={review.id} className="flex flex-wrap items-start gap-4 p-4">
                {image ? <img src={image} alt="" width={48} height={64} loading="lazy" className="h-16 w-12 shrink-0 rounded-md object-cover" /> : <span className="h-16 w-12 shrink-0 rounded-md bg-surface-3" />}
                <div className="min-w-0 flex-1 basis-64 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span role="img" aria-label={`${review.rating} out of ${MAX_STARS} stars`} className="flex text-accent">
                      {Array.from({ length: MAX_STARS }, (_, index) => <Star key={index} className={`h-4 w-4 ${index < Number(review.rating) ? "fill-current" : "opacity-30"}`} />)}
                    </span>
                    {!isShown(review) && <StatusChip status="Hidden" />}
                  </div>
                  <p className="max-w-prose text-pretty text-foreground">{review.comment}</p>
                  {(review.images ?? []).length > 0 && (
                    <div className="flex gap-2">{review.images?.map((photo) => <CustomerPhoto key={photo} photo={photo} alt="Photo from the customer" loading="lazy" className="h-14 w-14 rounded object-cover" />)}</div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {review.userId ? <button type="button" className="cursor-pointer text-foreground hover:text-accent" onClick={() => onOpenCustomer(String(review.userId))}>{review.userName}</button> : review.userName}
                    {" on "}
                    {product ? <a href={`/product/${getProductSlug(product)}`} target="_blank" rel="noreferrer" className="text-foreground hover:text-accent">{product.name}</a> : review.productName || "a deleted product"}
                    {review.orderId && ` · Order ${review.orderId}`} · {review.date}
                  </p>
                </div>
                <div className="flex gap-2">
                  <ActionButton disabled={busy !== null} onClick={() => void run(review.id, () => moderateReview(review.productId, review.id, isShown(review) ? "hide" : "approve"), () => (isShown(review) ? "Review hidden." : "Review is now in the shop."))}>
                    {isShown(review) ? "Hide" : "Show"}
                  </ActionButton>
                  <ActionButton variant="danger" onClick={() => setDeleting(review)}>Delete</ActionButton>
                </div>
              </li>
            );
          })}
        </ul>
      </AdminCard>

      {deleting && (
        <ConfirmDialog
          title={`Delete the review by ${deleting.userName}?`}
          description="This cannot be undone. To keep it but take it out of the shop, hide it instead."
          confirmLabel="Delete"
          isBusy={busy !== null}
          onConfirm={() => void run("delete", () => deleteReview(deleting.productId, deleting.id), () => "Review deleted.").finally(() => setDeleting(null))}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
