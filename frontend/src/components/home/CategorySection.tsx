import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { SectionHeading } from "@/components/shop/SectionHeading";
import { ShopLink } from "@/components/shop/ShopLink";
import type { CategoryCount } from "@/lib/homepage-content";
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

type Props = {
  title: string;
  subtitle?: string;
  tiles: CategoryTile[];
  categories: CategoryCount[];
};

/** Where each tile sits on wide screens, for the counts that make a balanced mosaic. */
const MOSAIC: Record<number, string[]> = {
  1: ["lg:col-span-4 lg:row-span-2"],
  2: ["lg:col-span-2 lg:row-span-2", "lg:col-span-2 lg:row-span-2"],
  3: ["lg:col-span-2 lg:row-span-2", "lg:col-span-2", "lg:col-span-2"],
  4: ["lg:col-span-2 lg:row-span-2", "lg:col-span-2", "", ""],
  5: ["lg:col-span-2 lg:row-span-2", "", "", "", ""],
};

/** Large tiles chosen in the admin, then every category that really has products. */
export function CategorySection({ title, subtitle, tiles, categories }: Props) {
  const mosaic = MOSAIC[tiles.length];
  return (
    <div className="space-y-5">
      <SectionHeading eyebrow={subtitle} title={title} action={{ label: "All fashion", href: "/categories" }} />
      {tiles.length > 0 && (
        <div className={cn("grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4", mosaic ? "lg:h-[540px] lg:grid-rows-2" : "lg:auto-rows-[260px]")}>
          {tiles.map((tile, index) => (
            <ShopLink
              key={tile.id}
              href={getCategoryTilePath(tile.name, tile.redirectUrl)}
              className={cn(
                "group relative block aspect-[4/5] overflow-hidden rounded-3xl bg-zinc-950 lg:aspect-auto",
                tiles.length % 2 === 1 && index === 0 && "col-span-2 aspect-[16/10]",
                mosaic?.[index],
              )}
            >
              <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
                <FocalImage src={tile.image || ""} alt="" framing={tile} />
              </span>
              <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4 text-white sm:p-5">
                <span className={cn("font-serif text-xl leading-none sm:text-2xl", index === 0 && "lg:text-5xl")}>{tile.name}</span>
                <ArrowUpRight size={20} aria-hidden="true" className="shrink-0 text-gold-soft transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </span>
            </ShopLink>
          ))}
        </div>
      )}
      {categories.length > 1 && (
        <nav aria-label="Product categories" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {categories.map(({ name, count }) => (
            <Link
              key={name}
              to="/categories"
              search={{ category: name }}
              className="flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-border-subtle px-5 text-sm transition-colors hover:border-gold/60 hover:text-accent"
            >
              {name}
              <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
