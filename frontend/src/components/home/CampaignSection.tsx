import { ArrowRight } from "@/components/icons";
import { FadeUp } from "@/components/motion/Reveal";
import { ShopLink } from "@/components/shop/ShopLink";
import { FocalImage } from "./FocalImage";

interface Campaign {
  image: string;
  heading?: string;
  ctaText?: string;
  redirectUrl?: string;
  focalX?: number;
  focalY?: number;
  scale?: number;
}

/** One wide photo with a heading and a button. */
export function CampaignSection({ campaign, fallbackImage }: { campaign: Campaign; fallbackImage?: string }) {
  return (
    <FadeUp>
      <ShopLink href={campaign.redirectUrl || "/categories"} className="group relative block aspect-[16/9] w-full overflow-hidden rounded-2xl bg-zinc-950 sm:rounded-3xl lg:aspect-[21/9]">
        <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
          <FocalImage src={campaign.image} fallbackSrc={fallbackImage} framing={campaign} />
        </span>
        <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent sm:bg-gradient-to-r" />
        <span className="absolute inset-0 flex max-w-xl flex-col items-start justify-end gap-3 p-4 sm:justify-center sm:gap-5 sm:p-12">
          <span className="text-balance font-serif text-xl leading-tight text-white sm:text-3xl md:text-5xl">{campaign.heading}</span>
          <span className="gold-btn is-compact">
            {campaign.ctaText || "Shop now"} <ArrowRight size={15} aria-hidden="true" />
          </span>
        </span>
      </ShopLink>
    </FadeUp>
  );
}
