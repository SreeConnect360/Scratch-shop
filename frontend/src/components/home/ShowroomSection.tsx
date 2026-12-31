import { CollectionRail } from "@/components/shop/collections/CollectionRail";
import type { RailCollection } from "@/components/shop/collections/rail-products";
import { useRailSettings } from "@/components/shop/collections/use-rail-settings";

interface ShowroomSectionProps {
  collection: RailCollection;
  slug: string;
  products: any[];
}

/** One clothes rail of the Collections page, on the homepage. */
export function ShowroomSection({ collection, slug, products }: ShowroomSectionProps) {
  return <CollectionRail collection={collection} slug={slug} products={products} {...useRailSettings()} />;
}
