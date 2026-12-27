import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import type { RefObject } from "react";

/** One continuous seam, drawn in a 100 × 1000 box that stretches over the whole page. */
const SEAM =
  "M 92 0 C 96 60, 98 90, 70 120 S 4 160, 3 220 S 60 280, 96 330 S 97 420, 50 450 S 2 500, 4 560 S 40 640, 95 680 S 98 770, 60 800 S 3 850, 5 910 S 40 980, 50 1000";

/** Cloth folds that sway while the page scrolls, and a gold thread that sews its way down. */
export function HomeBackdrop({ page }: { page: RefObject<HTMLDivElement | null> }) {
  const isStill = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: page, offset: ["start start", "end end"] });
  const progress = useSpring(scrollYProgress, { stiffness: 90, damping: 28, restDelta: 0.0005 });
  const nearX = useTransform(progress, [0, 1], ["-12%", "12%"]);
  const farX = useTransform(progress, [0, 1], ["10%", "-10%"]);
  const lean = useTransform(progress, [0, 0.5, 1], [-5, 4, -3]);
  // The needle runs a little ahead of what the shopper is reading.
  const seam = useTransform(progress, (value) => `inset(0 0 ${Math.max(0, 92 - value * 92)}% 0)`);

  return (
    <div aria-hidden="true" className="pointer-events-none">
      <div className="fixed inset-0 z-0 overflow-hidden">
        <motion.div style={isStill ? undefined : { x: farX }} className="cloth-folds-far absolute -inset-x-1/4 -inset-y-10" />
        <motion.div style={isStill ? undefined : { x: nearX, rotate: lean }} className="cloth-folds-near absolute -inset-x-1/4 -inset-y-1/4" />
      </div>
      <motion.div style={isStill ? undefined : { clipPath: seam }} className="absolute inset-0 z-0">
        <svg viewBox="0 0 100 1000" preserveAspectRatio="none" className="h-full w-full">
          <path d={SEAM} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeDasharray="16 10" strokeOpacity="0.75" vectorEffect="non-scaling-stroke" />
        </svg>
      </motion.div>
    </div>
  );
}
