import { motion } from "framer-motion";
import { useEffect, type ReactNode } from "react";
import { springs } from "@/lib/motion";

/** Where each marker was last, so it still glides when the next page draws the menu anew. Browser only. */
const lastSpots = new Map<string, number>();

interface SlidingMarkerProps {
  /** One name per menu. */
  id: string;
  index: number;
  count: number;
  axis: "x" | "y";
  children: ReactNode;
}

/** Marks the open entry of a menu whose entries are equally large, and glides from the last one. */
export function SlidingMarker({ id, index, count, axis, children }: SlidingMarkerProps) {
  useEffect(() => {
    lastSpots.set(id, index);
  }, [id, index]);
  const share = `${100 / count}%`;
  return (
    <motion.span
      aria-hidden="true"
      initial={{ [axis]: `${(lastSpots.get(id) ?? index) * 100}%` }}
      animate={{ [axis]: `${index * 100}%` }}
      transition={springs.smooth}
      style={axis === "x" ? { width: share } : { height: share }}
      className={axis === "x" ? "pointer-events-none absolute inset-y-0 left-0" : "pointer-events-none absolute inset-x-0 top-0"}
    >
      {children}
    </motion.span>
  );
}
