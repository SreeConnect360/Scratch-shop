import { Link } from "@tanstack/react-router";
import { ArrowRight } from "@/components/icons";
import type { Product } from "@/lib/data";
import type { Bucket } from "@/lib/portal-state";
import { CARD_WIDTHS } from "@/lib/image-size";
import { getCollectionSlug } from "@/lib/slug";
import { FocalImage } from "./FocalImage";
import { Rail } from "./Rail";
import { RailProduct } from "./RailProduct";

type Props = {
  title: string;
  subtitle?: string;
  collections: Bucket[];
  allCollections: Bucket[];
  sectionProducts: Product[];
  products: Product[];
};

/** A section the admin put together: its collections first, then its hand-picked pieces. */
export function CustomSection({ title, subtitle, collections, allCollections, sectionProducts, products }: Props) {
  return (
    <Rail eyebrow={subtitle} title={title}>
      {collections.map((collection) => (
        <CollectionTile
          key={collection.id}
          collection={collection}
          slug={getCollectionSlug(collection, allCollections)}
          image={collection.thumbnail || getStarImage(collection, products)}
        />
      ))}
      {sectionProducts.map((product) => (
        <RailProduct key={product.id} product={product} />
      ))}
    </Rail>
  );
}

function getStarImage(collection: Bucket, products: Product[]): string {
  const star =
    products.find((product) => product.id === collection.starProductId) ??
    products.find((product) => collection.productIds?.includes(product.id));
  return star?.image ?? "";
}

function CollectionTile({ collection, slug, image }: { collection: Bucket; slug: string; image: string }) {
  return (
    <Link
      to="/categories"
      search={{ bucketId: slug }}
      className="group relative block w-[44vw] max-w-[320px] shrink-0 snap-start overflow-hidden rounded-2xl bg-zinc-950 sm:min-h-[380px] sm:w-[320px] sm:rounded-3xl"
    >
      <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
        <FocalImage src={image} widths={CARD_WIDTHS} sizes="320px" />
      </span>
      <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 block p-3 text-white sm:p-5">
        <span className="block text-balance font-serif text-lg sm:text-2xl leading-tight">{collection.name}</span>
        <span className="mt-1 flex items-center gap-2 text-xs sm:mt-2 sm:text-sm text-gold-soft">
          See the collection <ArrowRight size={15} aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1" />
        </span>
      </span>
    </Link>
  );
}
