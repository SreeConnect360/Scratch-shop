import { FadeUp } from "@/components/motion/Reveal";
import { SectionHeading } from "@/components/shop/SectionHeading";
import type { Product } from "@/lib/data";
import { ProductLine } from "./ProductLine";

type Props = {
  title: string;
  products: Product[];
  /** Numbers and the best-seller link appear only when real sales or the admin set the order. */
  isRanked?: boolean;
};

/** Sales chart: compact rows instead of another line of cards. */
export function BestSellersSection({ title, products, isRanked = false }: Props) {
  return (
    <div className="space-y-5">
      <SectionHeading eyebrow={isRanked ? "Bought the most" : "Across the store"} title={title} action={{ label: "View all", href: isRanked ? "/bestsellers" : "/categories" }} />
      <FadeUp>
        <ol className="grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product, index) => (
            <li key={product.id}>
              <ProductLine product={product} rank={isRanked ? index + 1 : undefined} />
            </li>
          ))}
        </ol>
      </FadeUp>
    </div>
  );
}
