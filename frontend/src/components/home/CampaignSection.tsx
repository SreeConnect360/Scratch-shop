import { ArrowRight } from "lucide-react";
import { FadeUp } from "@/components/motion/Reveal";
import { ShopLink } from "@/components/shop/ShopLink";
import type { Product } from "@/lib/data";
import { cn } from "@/lib/utils";
import { FocalImage } from "./FocalImage";
import { ProductLine } from "./ProductLine";

interface Campaign {
  image: string;
  heading?: string;
  ctaText?: string;
  redirectUrl?: string;
  focalX?: number;
  focalY?: number;
  scale?: number;
}

type Props = {
  campaign: Campaign;
  /** Pieces from the collection the campaign links to. */
  products: Product[];
  collectionName?: string;
};

const SHOWN = 3;

/** Campaign photo with the pieces it sells listed next to it. */
export function CampaignSection({ campaign, products, collectionName }: Props) {
  const pieces = products.slice(0, SHOWN);
  const hasPieces = pieces.length > 0;
  return (
    <FadeUp className={cn("grid overflow-hidden rounded-3xl border border-border-subtle", hasPieces && "lg:grid-cols-[1.5fr_1fr]")}>
      <ShopLink href={campaign.redirectUrl || "/categories"} className="group relative block min-h-[320px] overflow-hidden bg-zinc-950 lg:min-h-[440px]">
        <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
          <FocalImage src={campaign.image} fallbackSrc={products[0]?.image} alt="" framing={campaign} />
        </span>
        <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
        <span className="absolute inset-x-0 bottom-0 block p-6 sm:p-10">
          <span className="block max-w-lg text-balance font-serif text-3xl leading-[1.05] tracking-tight text-white sm:text-5xl">{campaign.heading}</span>
          <span className="gold-btn mt-5">
            {campaign.ctaText || "Shop now"} <ArrowRight size={16} aria-hidden="true" />
          </span>
        </span>
      </ShopLink>
      {hasPieces && (
        <div className="flex flex-col justify-center gap-1 p-4 sm:p-6">
          <h3 className="px-2 pb-2 font-serif text-xl">{collectionName ? `In ${collectionName}` : "In this edit"}</h3>
          {pieces.map((product) => (
            <ProductLine key={product.id} product={product} />
          ))}
        </div>
      )}
    </FadeUp>
  );
}
