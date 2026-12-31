import { getCollectionSlug } from "@/lib/slug";
import { CollectionRail } from "./CollectionRail";
import type { RailCollection } from "./rail-products";
import { useRailSettings } from "./use-rail-settings";

interface CollectionsShowroomProps {
  collections: RailCollection[];
  products: any[];
}

/** Every published collection, one rail under another, in the admin's order. */
export function CollectionsShowroom({ collections, products }: CollectionsShowroomProps) {
  const settings = useRailSettings();
  return (
    <div>
      <h1 className="px-6 pt-10 text-center font-serif text-4xl font-bold text-foreground sm:text-5xl">
        Collections
      </h1>
      {collections.map((collection) => (
        <CollectionRail
          key={collection.id}
          collection={collection}
          slug={getCollectionSlug(collection, collections)}
          products={products}
          {...settings}
        />
      ))}
    </div>
  );
}
