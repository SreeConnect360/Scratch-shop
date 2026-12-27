import { Link, type LinkProps } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import type { ShopIcon } from "@/components/icons";
import { useInBrowser } from "@/hooks/use-in-browser";
import { buttonMotion, iconMotion, presence } from "@/lib/motion";
import { cn } from "@/lib/utils";

type Props = LinkProps & {
  icon: ShopIcon;
  label: string;
  count?: number;
  /** Pieces added to the bag fly to this one. */
  isBag?: boolean;
  /** Phones show only the few shortcuts that ask for it. */
  isOnPhone?: boolean;
};

const MAX_COUNT = 99;
/** Header shortcut with an optional count that pops when it changes. */
export function HeaderIconLink({ icon: Icon, label, count: savedCount = 0, isOnPhone = false, isBag, ...link }: Props) {
  // Counts live in the browser, so the server page and the first client render both show none.
  const isHydrated = useInBrowser();
  const count = isHydrated ? savedCount : 0;

  return (
    <Link
      {...link}
      data-no-press
      data-bag={isBag || undefined}
      aria-label={count > 0 ? `${label}, ${count} ${count === 1 ? "item" : "items"}` : label}
      className={cn("icon-hover h-11 w-11 rounded-full text-ink-muted md:block", isOnPhone ? "block" : "hidden")}
    >
      <motion.span
        variants={buttonMotion}
        initial={false}
        animate="rest"
        whileHover="hover"
        whileTap="tap"
        className="relative flex h-full w-full items-center justify-center"
      >
        <motion.span variants={iconMotion} className="flex"><Icon size={22} /></motion.span>
        <AnimatePresence>
          {count > 0 && (
            <motion.span
              key={count}
              aria-hidden="true"
              {...presence.pop}
              className="absolute right-0 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 font-sans text-[10px] font-bold leading-none text-obsidian [font-variant-numeric:tabular-nums]"
            >
              {Math.min(count, MAX_COUNT)}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.span>
    </Link>
  );
}
