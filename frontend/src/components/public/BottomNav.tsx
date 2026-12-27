import { Link, useLocation, type LinkProps } from "@tanstack/react-router";
import { AnimatePresence, motion, type TargetAndTransition } from "framer-motion";
import { useRef } from "react";
import { Home, Search, Shirt, ShoppingBag, User, type ShopIcon } from "@/components/icons";
import { useInBrowser } from "@/hooks/use-in-browser";
import { buttonMotion, easings, iconMotion, presence, springs } from "@/lib/motion";
import { cn } from "@/lib/utils";

type Tab = { key: string; label: string; icon: ShopIcon; link: LinkProps; isActive: (path: string) => boolean; gesture: TargetAndTransition };

const SHOP_PATHS = /^\/(categories|collections|category|brand|new-arrivals|trending|bestsellers|shop|search)(\/|$)/;

const LEFT: Tab[] = [
  { key: "home", label: "Home", icon: Home, link: { to: "/" }, isActive: (path) => path === "/", gesture: { y: [0, -5, 0] } },
  { key: "shop", label: "Shop", icon: Shirt, link: { to: "/categories" }, isActive: (path) => SHOP_PATHS.test(path), gesture: { rotate: [0, -13, 9, 0] } },
];
const RIGHT: Tab[] = [
  { key: "bag", label: "Bag", icon: ShoppingBag, link: { to: "/cart" }, isActive: (path) => path === "/cart" || path === "/checkout", gesture: { rotate: [0, 11, -8, 0] } },
  {
    key: "account",
    label: "Account",
    icon: User,
    link: { to: "/account", search: { tab: "profile" } },
    isActive: (path) => /^\/(account|orders|login|register|forgot-password)(\/|$)/.test(path),
    gesture: { scale: [1, 1.18, 1] },
  },
];
const MAX_COUNT = 99;

const COLUMNS = 5;
/** Left to right, with the search button in the middle. */
const COLUMN_OF: Record<string, number> = { home: 0, shop: 1, bag: 3, account: 4 };
const GESTURE = { duration: 0.45, ease: easings.enter };

type Props = { bagCount: number; onSearch: () => void };

/** Phone navigation. A gold marker glides to the open page, whose icon fills in and gives a small move. */
export default function BottomNav({ bagCount, onSearch }: Props) {
  const { pathname } = useLocation();
  // The bag lives in the browser, so the server page and the first drawing both show no count.
  const count = useInBrowser() ? bagCount : 0;
  const open = [...LEFT, ...RIGHT].find((tab) => tab.isActive(pathname));
  const renderTab = (tab: Tab) => <NavTab key={tab.key} tab={tab} isActive={tab === open} count={tab.key === "bag" ? count : 0} />;

  return (
    <nav aria-label="Main" data-no-press className="glass-bar fixed inset-x-0 bottom-0 z-[90] border-t border-border pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="relative mx-auto grid h-[62px] max-w-md grid-cols-5 items-stretch">
        <Marker column={open ? COLUMN_OF[open.key] : null} />
        {LEFT.map(renderTab)}
        <motion.button
          type="button"
          aria-label="Search"
          onClick={onSearch}
          variants={buttonMotion}
          initial={false}
          animate="rest"
          whileTap="tap"
          className="flex cursor-pointer items-center justify-center"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gold text-obsidian">
            <motion.span variants={iconMotion} className="flex"><Search size={22} /></motion.span>
          </span>
        </motion.button>
        {RIGHT.map(renderTab)}
      </div>
    </nav>
  );
}

/** Slides by whole columns with a transform, so it stays smooth while the next page is loading. */
function Marker({ column }: { column: number | null }) {
  const last = useRef(column ?? 0);
  if (column !== null) last.current = column;
  return (
    <motion.span
      aria-hidden="true"
      initial={false}
      animate={{ x: `${last.current * 100}%`, opacity: column === null ? 0 : 1 }}
      transition={springs.smooth}
      style={{ width: `${100 / COLUMNS}%` }}
      className="pointer-events-none absolute left-0 top-0 flex justify-center"
    >
      <span className="h-[3px] w-8 rounded-b-full bg-gold" />
    </motion.span>
  );
}

function NavTab({ tab, isActive, count }: { tab: Tab; isActive: boolean; count: number }) {
  const { icon: Icon, label, link, gesture } = tab;
  return (
    <Link
      {...link}
      aria-label={count > 0 ? `${label}, ${count} ${count === 1 ? "item" : "items"}` : label}
      aria-current={isActive ? "page" : undefined}
      data-bag={tab.key === "bag" || undefined}
      className="select-none"
    >
      <motion.span
        variants={buttonMotion}
        initial={false}
        animate="rest"
        whileTap="tap"
        className={cn(
          "flex h-full flex-col items-center justify-center gap-1 transition-colors duration-200",
          isActive ? "text-gold" : "text-ink-muted",
        )}
      >
        <motion.span initial={false} animate={isActive ? gesture : { y: 0, rotate: 0, scale: 1 }} transition={GESTURE} className="relative flex h-6 w-6">
          <Icon size={24} className={cn("absolute inset-0 transition-opacity duration-200", isActive && "opacity-0")} />
          <motion.span
            initial={false}
            animate={{ scale: isActive ? 1 : 0.5, opacity: isActive ? 1 : 0 }}
            transition={springs.snappy}
            className="absolute inset-0 flex"
          >
            <Icon size={24} isFilled />
          </motion.span>
          <AnimatePresence>
            {count > 0 && (
              <motion.span
                key={count}
                aria-hidden="true"
                {...presence.pop}
                className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold leading-none text-obsidian tabular-nums"
              >
                {Math.min(count, MAX_COUNT)}
              </motion.span>
            )}
          </AnimatePresence>
        </motion.span>
        <span className="text-[11px] font-semibold leading-none">{label}</span>
      </motion.span>
    </Link>
  );
}
