import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import type { ShopIcon } from "@/components/icons";
import { easings } from "@/lib/motion";
import { usePortal } from "@/lib/portal-state";
import { isSoldOut } from "@/lib/size-stock";
import { ProductRow } from "./ProductRow";
import { SectionHeading } from "./SectionHeading";

type Props = {
  icon: ShopIcon;
  title: string;
  text: string;
};

const SUGGESTION_COUNT = 4;

/** Empty bag or wishlist: one clear next step, then pieces that can be bought right now. */
export function EmptyState({ icon: Icon, title, text }: Props) {
  const { state } = usePortal();
  const published = (state.products || []).filter(
    (product) => !product.status || String(product.status).toUpperCase() === "PUBLISHED",
  );
  const suggestions = published.filter((product) => !isSoldOut(product)).slice(0, SUGGESTION_COUNT);

  return (
    <div className="space-y-14 pb-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: easings.settle }}
        className="flex flex-col items-center gap-5 px-6 pt-16 text-center"
      >
        <span className="relative flex h-20 w-20 items-center justify-center rounded-full border border-gold/30 bg-gold/10 text-gold">
          <span aria-hidden="true" className="absolute inset-0 rounded-full bg-gold/20 blur-2xl" />
          <Icon className="relative h-8 w-8" strokeWidth={1.5} />
        </span>
        <h1 className="font-serif text-3xl">{title}</h1>
        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{text}</p>
        <Link to="/categories" className="gold-btn">
          Browse all pieces
        </Link>
      </motion.div>

      {suggestions.length > 0 && (
        <section className="mx-auto max-w-7xl space-y-6 px-3 sm:px-5">
          <SectionHeading eyebrow="In stock now" title="Ready to order" />
          <ProductRow products={suggestions} />
        </section>
      )}
    </div>
  );
}
