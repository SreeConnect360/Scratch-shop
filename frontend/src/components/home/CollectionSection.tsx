import { Link } from "@tanstack/react-router";
import { ArrowRight } from "@/components/icons";
import { FadeUp } from "@/components/motion/Reveal";
import type { Product } from "@/lib/data";
import { FocalImage } from "./FocalImage";
import { RailTrack } from "./Rail";
import { RailProduct } from "./RailProduct";

type Props = {
  title: string;
  /** Address name of the collection the cover opens. */
  slug: string;
  cover: string;
  framing?: { focalX?: number; focalY?: number; scale?: number };
  products: Product[];
};

/** One collection: a wide cover with its name, then its products in a sideways line. */
export function CollectionSection({ title, slug, cover, framing, products }: Props) {
  return (
    <div className="space-y-5">
      <FadeUp>
        <Link to="/categories" search={{ bucketId: slug }} className="group relative block aspect-[2/1] w-full overflow-hidden rounded-2xl sm:rounded-3xl bg-zinc-950 lg:aspect-[3/1]">
          <span className="absolute inset-0 transition-transform duration-1000 ease-out group-hover:scale-105">
            <FocalImage src={cover} fallbackSrc={products[0]?.image} framing={framing} />
          </span>
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/45 sm:gap-3 px-4 text-center">
            <h2 className="text-balance font-serif text-2xl text-white md:text-5xl">{title}</h2>
            <span className="flex items-center gap-2 text-sm text-gold-soft">
              Explore <ArrowRight size={16} aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1" />
            </span>
          </span>
        </Link>
      </FadeUp>
      <RailTrack label={title}>
        {products.map((product) => <RailProduct key={product.id} product={product} />)}
      </RailTrack>
    </div>
  );
}
