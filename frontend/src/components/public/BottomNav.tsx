import { Link, useLocation, type LinkProps } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Home, Search, Shirt, ShoppingBag, User, type ShopIcon } from "@/components/icons";
import { useInBrowser } from "@/hooks/use-in-browser";
import { cn } from "@/lib/utils";

type Tab = { key: string; label: string; icon: ShopIcon; link: LinkProps; isActive: (path: string) => boolean };

const SHOP_PATHS = /^\/(categories|collections|category|brand|new-arrivals|trending|bestsellers|shop|search)(\/|$)/;

const LEFT: Tab[] = [
  { key: "home", label: "Home", icon: Home, link: { to: "/" }, isActive: (path) => path === "/" },
  { key: "shop", label: "Shop", icon: Shirt, link: { to: "/categories" }, isActive: (path) => SHOP_PATHS.test(path) },
];
const RIGHT: Tab[] = [
  { key: "bag", label: "Bag", icon: ShoppingBag, link: { to: "/cart" }, isActive: (path) => path === "/cart" || path === "/checkout" },
  {
    key: "account",
    label: "Account",
    icon: User,
    link: { to: "/account", search: { tab: "profile" } },
    isActive: (path) => /^\/(account|orders|login|register|forgot-password)(\/|$)/.test(path),
  },
];
const MAX_COUNT = 99;

type Props = { bagCount: number; onSearch: () => void };

/** Phone navigation. A glowing pill slides to the page that is open and its icon fills in. */
export default function BottomNav({ bagCount, onSearch }: Props) {
  const { pathname } = useLocation();
  // The bag lives in the browser, so the server page and the first drawing both show no count.
  const count = useInBrowser() ? bagCount : 0;
  const renderTab = (tab: Tab) => <NavTab key={tab.key} tab={tab} isActive={tab.isActive(pathname)} count={tab.key === "bag" ? count : 0} />;

  return (
    <nav aria-label="Main" className="glass-dock fixed inset-x-0 bottom-0 z-[90] pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="mx-auto grid h-[62px] max-w-md grid-cols-5 items-stretch px-1">
        {LEFT.map(renderTab)}
        <button type="button" aria-label="Search" onClick={onSearch} className="group relative flex cursor-pointer items-center justify-center">
          <span className="flex h-12 w-12 -translate-y-3 items-center justify-center rounded-full bg-gradient-to-br from-gold-soft via-gold to-gold-deep text-obsidian shadow-[0_8px_20px_-6px_rgba(200,169,106,0.8)] ring-4 ring-background transition-shadow duration-200 group-active:shadow-[0_0_26px_2px_rgba(200,169,106,0.95)]">
            <Search size={23} />
          </span>
        </button>
        {RIGHT.map(renderTab)}
      </div>
    </nav>
  );
}

function NavTab({ tab, isActive, count }: { tab: Tab; isActive: boolean; count: number }) {
  const { icon: Icon, label, link } = tab;
  return (
    <Link
      {...link}
      aria-label={count > 0 ? `${label}, ${count} ${count === 1 ? "item" : "items"}` : label}
      aria-current={isActive ? "page" : undefined}
      className="relative flex flex-col items-center justify-center gap-0.5"
    >
      <motion.span
        key={isActive ? "open" : "closed"}
        initial={isActive ? { y: 6, scale: 0.8 } : false}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 520, damping: 14 }}
        className="relative flex h-8 w-14 items-center justify-center"
      >
        {isActive && (
          <motion.span
            layoutId="dock-pill"
            aria-hidden="true"
            transition={{ type: "spring", stiffness: 380, damping: 26 }}
            className="absolute inset-0 rounded-full bg-gold/20 shadow-[0_0_18px_-2px_rgba(200,169,106,0.65)] ring-1 ring-gold/40"
          />
        )}
        <Icon size={23} isFilled={isActive} className={cn("relative transition-colors", isActive ? "text-gold" : "text-ink-muted")} />
        {count > 0 && (
          <motion.span
            key={count}
            aria-hidden="true"
            initial={{ scale: 0.5 }}
            animate={{ scale: 1 }}
            className="absolute right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold leading-none text-obsidian tabular-nums"
          >
            {Math.min(count, MAX_COUNT)}
          </motion.span>
        )}
      </motion.span>
      <span className={cn("text-[11px] leading-tight transition-colors", isActive ? "font-bold text-gold" : "text-ink-muted")}>{label}</span>
    </Link>
  );
}
