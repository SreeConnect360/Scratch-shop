import type { Suggestions } from "@/lib/related-products";
import { NoticePage } from "./NoticePage";
import { ProductRow } from "./ProductRow";
import { SectionHeading } from "./SectionHeading";

interface ProductUnavailableProps {
  /** Set when the piece still exists but is hidden from the shop. */
  hiddenName?: string;
  suggestions: Suggestions[];
}

export function ProductUnavailable({ hiddenName, suggestions }: ProductUnavailableProps) {
  return (
    <div className="min-h-[60vh] pt-16">
      {hiddenName ? (
        <NoticePage label="Currently unavailable" title={hiddenName}>
          This piece is not on sale right now. It may come back later, so do check again. Until then, there is plenty more to see.
        </NoticePage>
      ) : (
        <NoticePage label="No longer available" title="This piece has left the shop">
          We don't sell this product any more, or the link has a typing mistake. The rest of the collection is still here for you.
        </NoticePage>
      )}
      {suggestions.map(({ title, products }) => (
        <section key={title} className="mx-auto max-w-7xl px-3 pb-16 sm:px-5">
          <SectionHeading title={title} />
          <ProductRow products={products} />
        </section>
      ))}
    </div>
  );
}
