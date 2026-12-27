import type { SVGProps } from "react";

export interface ShopIconProps extends Omit<SVGProps<SVGSVGElement>, "ref"> {
  size?: number | string;
  /** Solid shape, for the page that is open or something the shopper has chosen. */
  isFilled?: boolean;
}

export type ShopIcon = (props: ShopIconProps) => React.JSX.Element;

interface Path {
  d: string;
  opacity?: number;
}

const NOT_CHOSEN = /(^|\s)fill-(none|transparent)(?=\s|$)/g;

/** One icon family for the whole shop, so weight and corners match everywhere. */
export function createIcon(shape: Path[], solidShape: Path[] = shape): ShopIcon {
  return function ShopIconView({ size = 24, isFilled = false, strokeWidth: _lineWidth, fill, className = "", ...rest }) {
    // Pages mark something as chosen with a `fill-…` class. "transparent" means not chosen, and must not hide the outline.
    const shownClass = className.replace(NOT_CHOSEN, "");
    const isSolid = isFilled || fill === "currentColor" || /(^|\s)fill-/.test(shownClass);
    const isLabelled = Boolean(rest["aria-label"]);
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 256 256"
        width={size}
        height={size}
        fill="currentColor"
        {...rest}
        className={`shop-icon shrink-0 ${shownClass}`}
        aria-hidden={rest["aria-hidden"] ?? (isLabelled ? undefined : true)}
      >
        {(isSolid ? solidShape : shape).map((path) => <path key={path.d} {...path} />)}
      </svg>
    );
  };
}
