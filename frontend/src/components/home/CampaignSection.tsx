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
      <ShopLink href={campaign.redirectUrl || "/categories"} className="group relative block aspect-[4/5] max-h-[60svh] w-full overflow-hidden rounded-3xl bg-zinc-950 sm:aspect-[16/10] lg:aspect-[21/9]">
        <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
          <FocalImage src={campaign.image} fallbackSrc={fallbackImage} framing={campaign} />
        </span>
        <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent sm:bg-gradient-to-r" />
        <span className="absolute inset-0 flex max-w-xl flex-col items-start justify-end gap-5 p-6 sm:justify-center sm:p-12">
          <span className="text-balance font-serif text-3xl leading-tight text-white md:text-5xl">{campaign.heading}</span>
          <span className="gold-btn">
            {campaign.ctaText || "Shop now"} <ArrowRight size={15} aria-hidden="true" />
          </span>
        </span>
      </ShopLink>
    </FadeUp>
  );
}
