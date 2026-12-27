import { Link } from "@tanstack/react-router";
import { SmartImage } from "@/components/shop/SmartImage";
import { CARD_WIDTHS } from "@/lib/image-size";
import type { RailProduct } from "./rail-products";

interface HangingRailProps {
  products: RailProduct[];
}

/**
 * The same clothes rail drawn with CSS perspective, only for browsers that cannot draw 3D.
 * Sizes follow the 3D camera: one of its units is 26% of the stage height.
 */
export function HangingRail({ products }: HangingRailProps) {
  return (
    <div className="absolute inset-0 [container-type:size]">
      <span className="absolute inset-x-0 top-[15%] z-10 h-[5px] bg-gradient-to-b from-gold-soft via-gold to-gold-deep" />
      <ul
        className="no-scrollbar flex h-full justify-center-safe overflow-x-auto overflow-y-hidden overscroll-x-contain px-[12cqh] pt-[15cqh]"
        style={{ ["--gap" as string]: `clamp(16.2cqh, ${86 / Math.max(products.length, 1)}cqw, 31.2cqh)` }}
      >
        {products.map((product) => (
          <li key={product.id} className="group/piece relative flex w-[var(--gap)] shrink-0 justify-center hover:z-20 focus-within:z-20">
              <Link
                to="/product/$productId"
                params={{ productId: product.slug }}
                aria-label={`${product.name}, ${product.price}`}
                className="flex flex-col items-center outline-none"
              >
                <Piece product={product} />
                <span className="pointer-events-none absolute top-[62cqh] w-max max-w-48 text-center text-sm opacity-0 transition-opacity duration-200 group-focus-within/piece:opacity-100 group-hover/piece:opacity-100">
                  <span className="block truncate font-semibold text-foreground">{product.name}</span>
                  <span className="tabular-nums text-muted-foreground">{product.price}</span>
                </span>
              </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Piece({ product }: { product: RailProduct }) {
  return (
    <span className="flex flex-col items-center">
      <span className="h-[6cqh] w-[2px] bg-gradient-to-b from-zinc-300 to-zinc-500" />
      <span className="block aspect-[3/4] h-[50cqh] transition-transform duration-500 ease-out [transform:perspective(900px)_rotateY(-58deg)] group-focus-within/piece:[transform:perspective(900px)_rotateY(0deg)] group-hover/piece:[transform:perspective(900px)_rotateY(0deg)]">
        <SmartImage
          src={product.image}
          widths={CARD_WIDTHS}
          sizes="200px"
          className="h-full w-full object-cover rounded-t-[42%_12%]"
        />
      </span>
    </span>
  );
}
