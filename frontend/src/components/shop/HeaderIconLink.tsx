import { Link, type LinkProps } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { useInBrowser } from "@/hooks/use-in-browser";
import { cn } from "@/lib/utils";

type Props = LinkProps & {
  icon: LucideIcon;
  label: string;
  count?: number;
  /** Phones show only the few shortcuts that ask for it. */
  isOnPhone?: boolean;
};

const MAX_COUNT = 99;
/** Header shortcut with an optional count that pops when it changes. */
export function HeaderIconLink({ icon: Icon, label, count: savedCount = 0, isOnPhone = false, ...link }: Props) {
  // Counts live in the browser, so the server page and the first client render both show none.
  const isHydrated = useInBrowser();
  const count = isHydrated ? savedCount : 0;

  return (
    <Link
      {...link}
      aria-label={count > 0 ? `${label}, ${count} ${count === 1 ? "item" : "items"}` : label}
      className={cn(
        "relative h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-[color,transform] duration-300 hover:scale-110 hover:text-ink active:scale-95 md:flex",
        isOnPhone ? "flex" : "hidden",
      )}
    >
      <Icon size={18} strokeWidth={1.8} />
      <AnimatePresence>
        {count > 0 && (
          <motion.span
            key={count}
            aria-hidden="true"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="absolute right-0 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 font-sans text-[10px] font-bold leading-none text-obsidian [font-variant-numeric:tabular-nums]"
          >
            {Math.min(count, MAX_COUNT)}
          </motion.span>
        )}
      </AnimatePresence>
    </Link>
  );
}
