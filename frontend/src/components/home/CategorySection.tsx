import { ArrowUpRight } from "@/components/icons";
import { FadeUp } from "@/components/motion/Reveal";
import { ShopLink } from "@/components/shop/ShopLink";
import { CARD_WIDTHS, TILE_SIZES } from "@/lib/image-size";
import { getCategoryTilePath } from "@/lib/shop-links";
import { cn } from "@/lib/utils";
import { FocalImage } from "./FocalImage";

interface CategoryTile {
  id: string;
  name?: string;
  image?: string;
  redirectUrl?: string;
  focalX?: number;
  focalY?: number;
  scale?: number;
}

type Props = { title: string; subtitle?: string; tiles: CategoryTile[] };

/** More tiles than this start a second row on wide screens. */
const COLUMNS: Record<number, string> = {
  1: "md:grid-cols-2",
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
  4: "md:grid-cols-4",
  5: "md:grid-cols-5",
  6: "md:grid-cols-3 lg:grid-cols-6",
};
const DEFAULT_COLUMNS = "md:grid-cols-4";

/** Centred heading over tall department photos. */
export function CategorySection({ title, subtitle, tiles }: Props) {
  if (tiles.length === 0) return null;
  return (
    <div>
      <FadeUp className="mb-4 text-center sm:mb-10">
        {subtitle?.trim() && (
          <p className="mb-1.5 flex items-center justify-center gap-3 text-[10px] uppercase tracking-[0.2em] sm:mb-3 sm:text-xs sm:tracking-[0.24em] text-accent">
            <span className="h-px w-8 bg-gold/50" aria-hidden="true" />
            {subtitle}
            <span className="h-px w-8 bg-gold/50" aria-hidden="true" />
          </p>
        )}
        <h2 className="text-balance font-serif text-2xl sm:text-4xl">{title}</h2>
      </FadeUp>
      <div className={cn("grid grid-cols-2 gap-3 sm:gap-5", COLUMNS[tiles.length] ?? DEFAULT_COLUMNS)}>
        {tiles.map((tile) => (
          <FadeUp key={tile.id}>
            <ShopLink href={getCategoryTilePath(tile.name, tile.redirectUrl)} className="group relative block aspect-square overflow-hidden md:aspect-[3/4] rounded-2xl bg-surface">
              <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-110">
                <FocalImage src={tile.image || ""} framing={tile} widths={CARD_WIDTHS} sizes={TILE_SIZES} />
              </span>
              <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 text-white sm:p-5">
                <span className="font-serif text-base leading-tight sm:text-xl">{tile.name}</span>
                <ArrowUpRight size={18} aria-hidden="true" className="shrink-0 text-gold-soft transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </span>
            </ShopLink>
          </FadeUp>
        ))}
      </div>
    </div>
  );
}
