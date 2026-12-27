import { Link, useLocation, type LinkProps } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Home, Search, Shirt, ShoppingBag, User, type LucideIcon } from "lucide-react";
import { useInBrowser } from "@/hooks/use-in-browser";
import { cn } from "@/lib/utils";

type Tab = { key: string; label: string; icon: LucideIcon; link: LinkProps; isActive: (path: string) => boolean };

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

/** Phone navigation. The gold stitches slide along to the page that is open. */
export default function BottomNav({ bagCount, onSearch }: Props) {
  const { pathname } = useLocation();
  // The bag lives in the browser, so the server page and the first drawing both show no count.
  const count = useInBrowser() ? bagCount : 0;
  const renderTab = (tab: Tab) => <NavTab key={tab.key} tab={tab} isActive={tab.isActive(pathname)} count={tab.key === "bag" ? count : 0} />;

  return (
    <nav aria-label="Main" className="glass-dock fixed inset-x-0 bottom-0 z-[90] pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="mx-auto grid h-[62px] max-w-md grid-cols-5 items-stretch px-1">
        {LEFT.map(renderTab)}
        <button type="button" aria-label="Search" onClick={onSearch} className="relative flex cursor-pointer items-center justify-center transition-transform duration-150 active:scale-90">
          <span className="flex h-12 w-12 -translate-y-3 items-center justify-center rounded-full bg-gradient-to-br from-gold-soft via-gold to-gold-deep text-obsidian shadow-[0_8px_20px_-6px_rgba(200,169,106,0.8)] ring-4 ring-background">
            <Search size={21} strokeWidth={2.1} />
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
      className="relative flex flex-col items-center justify-center gap-0.5 transition-transform duration-150 active:scale-90"
    >
      {isActive && (
        <motion.span layoutId="dock-stitch" aria-hidden="true" transition={{ type: "spring", stiffness: 420, damping: 34 }} className="absolute inset-x-4 top-0 border-t-[3px] border-dashed border-gold" />
      )}
      <motion.span animate={{ y: isActive ? -1 : 0, scale: isActive ? 1.1 : 1 }} transition={{ type: "spring", stiffness: 420, damping: 20 }} className="relative">
        <Icon size={21} strokeWidth={isActive ? 2.1 : 1.7} className={cn("transition-colors", isActive ? "text-gold" : "text-ink-muted")} />
        {count > 0 && (
          <motion.span
            key={count}
            aria-hidden="true"
            initial={{ scale: 0.5 }}
            animate={{ scale: 1 }}
            className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold leading-none text-obsidian tabular-nums"
          >
            {Math.min(count, MAX_COUNT)}
          </motion.span>
        )}
      </motion.span>
      <span className={cn("text-[11px] leading-tight transition-colors", isActive ? "font-bold text-gold" : "text-ink-muted")}>{label}</span>
    </Link>
  );
}
