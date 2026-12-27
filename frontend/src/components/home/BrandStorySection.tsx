import { ArrowRight } from "lucide-react";
import { FadeUp } from "@/components/motion/Reveal";
import { ShopLink } from "@/components/shop/ShopLink";
import { FocalImage } from "./FocalImage";

interface BrandStory {
  title?: string;
  text?: string;
  image1?: string;
  image2?: string;
  buttonText?: string;
  linkText?: string;
  redirectUrl?: string;
  linkUrl?: string;
}

/** Two overlapping photos and the store's own words. */
export function BrandStorySection({ story }: { story: BrandStory }) {
  return (
    <FadeUp className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
      <div className="relative h-[320px] sm:h-[420px]">
        {story.image1 && (
          <div className="absolute inset-y-0 left-0 w-[72%] overflow-hidden rounded-3xl bg-zinc-950">
            <FocalImage src={story.image1} />
          </div>
        )}
        {story.image2 && (
          <div className="absolute bottom-6 right-0 top-16 w-[40%] overflow-hidden rounded-3xl border-4 border-background bg-zinc-950">
            <FocalImage src={story.image2} />
          </div>
        )}
      </div>
      <div className="space-y-5">
        <h2 className="text-balance font-serif text-3xl leading-[1.08] tracking-tight sm:text-5xl">
          {story.title?.trim() || <>Quiet luxury, <span className="gold-text">loudly crafted.</span></>}
        </h2>
        <p className="max-w-[60ch] text-pretty leading-relaxed text-muted-foreground">{story.text}</p>
        <ShopLink href={story.redirectUrl || story.linkUrl || "/categories"} className="outline-btn">
          {story.buttonText || story.linkText || "Our story"} <ArrowRight size={15} aria-hidden="true" />
        </ShopLink>
      </div>
    </FadeUp>
  );
}
