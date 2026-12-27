import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBag } from "@/components/icons";
import { SuccessTick } from "@/components/motion/SuccessTick";
import { presence } from "@/lib/motion";

/** The icon of an "Add to bag" button; it turns into a tick for the moment the button says "Added". */
export function BagState({ isAdded }: { isAdded: boolean }) {
  return (
    <span className="relative inline-flex h-4 w-4 shrink-0 text-accent">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={String(isAdded)} {...presence.pop} className="inline-flex h-4 w-4">
          {isAdded ? <SuccessTick className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
