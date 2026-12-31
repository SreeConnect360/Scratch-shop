import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { CARD_WIDTHS, GALLERY_SIZES, GALLERY_WIDTHS, getSizedImage } from "@/lib/image-size";
import { cn, prefersReducedMotion } from "@/lib/utils";
import { PhotoViewer } from "./PhotoViewer";
import { SmartImage } from "./SmartImage";

type Props = {
  photos: string[];
  name: string;
  /** What the photos show, also for image search. */
  alt: string;
  /** Buttons laid over the top of the photo. */
  children?: ReactNode;
};

const ARROW =
  "absolute top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-black/80 md:flex";

/** Product photos: swipe or use the arrows to browse, press one to open it full screen. */
export function ProductGallery({ photos, name, alt, children }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const count = photos.length;
  const shown = Math.min(index, count - 1);

  // The scroll position decides which photo is current, so a swipe and a button never disagree.
  const goTo = (next: number, isSmooth = true) => {
    const element = track.current;
    element?.scrollTo({
      left: ((next + count) % count) * element.clientWidth,
      behavior: isSmooth && !prefersReducedMotion() ? "smooth" : "instant",
    });
  };
  const readPosition = () => {
    const element = track.current;
    if (element?.clientWidth) setIndex(Math.round(element.scrollLeft / element.clientWidth));
  };

  // After a refresh the browser may put the line back where it was before this code was running.
  useEffect(readPosition, []);

  const thumbnails = (className: string) => (
    <div className={className}>
      {photos.map((photo, place) => (
        <button
          key={photo + place}
          type="button"
          aria-label={`Show photo ${place + 1}`}
          aria-current={place === shown}
          onClick={() => goTo(place)}
          className={cn(
            "h-16 w-[3.25rem] shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 transition-[opacity,border-color] md:h-20 md:w-16",
            place === shown ? "border-accent" : "border-border/40 opacity-65 hover:opacity-100",
          )}
        >
          <img src={getSizedImage(photo, CARD_WIDTHS[0])} alt="" className="h-full w-full object-cover" />
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-3 md:flex-row">
      {count > 1 && thumbnails("no-scrollbar hidden max-h-[480px] shrink-0 flex-col gap-2.5 overflow-y-auto md:flex")}

      <div className="relative aspect-[3/4] min-w-0 flex-1 overflow-hidden rounded-2xl border border-border/40 bg-black/5 sm:aspect-[4/5] sm:rounded-3xl dark:bg-black/40">
        <div ref={track} data-gallery onScroll={readPosition} className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain">
          {photos.map((photo, place) => (
            <button
              key={photo + place}
              type="button"
              data-no-press
              aria-label={`Open photo ${place + 1} of ${count} full screen`}
              onClick={() => setIsOpen(true)}
              className="h-full w-full shrink-0 cursor-zoom-in snap-start snap-always"
            >
              <SmartImage src={photo} widths={GALLERY_WIDTHS} sizes={GALLERY_SIZES} isFirst={place === 0} loading="eager" alt={place === 0 ? alt : `${alt}, photo ${place + 1}`} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        {children}
        {count > 1 && (
          <>
            <button type="button" aria-label="Previous photo" onClick={() => goTo(shown - 1)} className={cn(ARROW, "left-3")}><ChevronLeft size={20} /></button>
            <button type="button" aria-label="Next photo" onClick={() => goTo(shown + 1)} className={cn(ARROW, "right-3")}><ChevronRight size={20} /></button>
            <span aria-hidden="true" className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/50 px-3 py-1.5 backdrop-blur-md">
              {photos.map((photo, place) => (
                <span key={photo + place} className={cn("h-1.5 rounded-full transition-[width,background-color] duration-300", place === shown ? "w-5 bg-accent" : "w-1.5 bg-white/45")} />
              ))}
            </span>
          </>
        )}
      </div>

      {count > 1 && thumbnails("no-scrollbar flex gap-2 overflow-x-auto md:hidden")}

      <PhotoViewer photos={photos} name={name} index={shown} onIndexChange={(next) => { setIndex(next); goTo(next, false); }} isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </div>
  );
}
