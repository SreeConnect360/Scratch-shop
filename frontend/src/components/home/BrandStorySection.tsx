import { ArrowRight } from "@/components/icons";
import { FadeUp } from "@/components/motion/Reveal";
import { ShopLink } from "@/components/shop/ShopLink";
import type { Product } from "@/lib/data";
import { CARD_WIDTHS } from "@/lib/image-size";
import { FocalImage } from "./FocalImage";

interface BrandStory {
  title?: string;
  text?: string;
  image1?: string;
  buttonText?: string;
  linkText?: string;
  redirectUrl?: string;
  linkUrl?: string;
}

const DEFAULT_TITLE = "Quiet luxury, loudly crafted.";

/** Photo on one side; the store's own words and a few facts on the other. */
export function BrandStorySection({ story, products }: { story: BrandStory; products: Product[] }) {
  const brands = new Set(products.map((product) => product.house).filter(Boolean)).size;
  const facts = [
    { value: String(products.length), label: products.length === 1 ? "Piece in store" : "Pieces in store" },
    { value: String(brands), label: brands === 1 ? "Brand" : "Brands" },
    { value: "7 days", label: "To return" },
  ];
  return (
    <div className="grid items-center gap-9 lg:grid-cols-2 lg:gap-16">
      <FadeUp className="relative">
        <div className="relative aspect-[16/9] overflow-hidden rounded-2xl sm:rounded-3xl bg-surface lg:aspect-[4/5] lg:max-h-[640px] lg:w-full">
          <FocalImage src={story.image1 || ""} fallbackSrc={products[0]?.image} widths={[...CARD_WIDTHS, 960, 1280]} sizes="(max-width: 1023px) 92vw, 580px" />
        </div>
        <figure className="absolute -bottom-6 right-3 max-w-52 rounded-xl border border-border-subtle bg-card p-3 sm:max-w-60 sm:p-4 shadow-lg">
          <p className="font-serif text-accent">ReeVibes</p>
          <p className="mt-1 text-xs leading-snug sm:text-sm">Chosen piece by piece, for the way you dress.</p>
        </figure>
      </FadeUp>
      <FadeUp className="space-y-4 sm:space-y-6">
        <h2 className="text-balance font-serif text-2xl leading-[1.15] sm:text-4xl lg:text-5xl">{story.title?.trim() || DEFAULT_TITLE}</h2>
        <p className="max-w-prose text-pretty leading-relaxed text-muted-foreground">{story.text}</p>
        <dl className="grid grid-cols-3 divide-x divide-border-subtle border-y border-border-subtle py-3 text-center">
          {facts.map(({ value, label }) => (
            <div key={label} className="flex flex-col-reverse px-2">
              <dt className="mt-1 text-xs text-muted-foreground sm:text-sm">{label}</dt>
              <dd className="font-serif text-xl text-accent sm:text-2xl">{value}</dd>
            </div>
          ))}
        </dl>
        <ShopLink href={story.redirectUrl || story.linkUrl || "/about"} className="outline-btn">
          {story.buttonText || story.linkText || "Discover our story"} <ArrowRight size={15} aria-hidden="true" />
        </ShopLink>
      </FadeUp>
    </div>
  );
}
