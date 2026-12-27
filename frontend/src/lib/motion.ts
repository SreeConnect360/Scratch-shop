import type { Transition, Variants } from "framer-motion";

/** Springs for anything that answers a finger or the mouse. */
export const springs = {
  /** Buttons and taps: arrives fast, barely overshoots. */
  snappy: { type: "spring", stiffness: 520, damping: 32, mass: 0.7 },
  /** Icons and badges: a small, friendly overshoot. */
  bouncy: { type: "spring", stiffness: 460, damping: 16, mass: 0.7 },
  /** Things that travel, such as the marker in the bottom menu. */
  smooth: { type: "spring", stiffness: 340, damping: 34, mass: 0.9 },
} as const satisfies Record<string, Transition>;

type Curve = readonly [number, number, number, number];

/** Fast start, long soft landing. */
export const easings = {
  enter: [0.16, 1, 0.3, 1],
  /** Gentler version for large blocks of the page. */
  settle: [0.2, 0.7, 0.2, 1],
  exit: [0.4, 0, 1, 1],
} as const satisfies Record<string, Curve>;

/** The same curve for CSS and the browser's own animations. */
export const toCssEasing = (curve: Curve): string => `cubic-bezier(${curve.join(", ")})`;

/** CSS has no springs, so this curve overshoots a little instead. */
export const PRESS_EASING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

/**
 * Button and icon move together. Put `buttonMotion` on the pressed element (or a wrapper that fills
 * it) and `iconMotion` on the icon inside; the icon follows without any state.
 */
export const buttonMotion: Variants = {
  rest: { scale: 1, transition: springs.snappy },
  hover: { scale: 1, transition: springs.snappy },
  tap: { scale: 0.92, transition: springs.snappy },
};

export const iconMotion: Variants = {
  rest: { scale: 1, rotate: 0, y: 0, transition: springs.bouncy },
  hover: { scale: 1.12, rotate: -6, y: -1, transition: springs.bouncy },
  tap: { scale: 0.86, rotate: 0, y: 0, transition: springs.snappy },
};

/** Use inside `AnimatePresence`: `<motion.div {...presence.pop}>`. */
export const presence = {
  /** Counts and badges. */
  pop: {
    initial: { scale: 0.4, opacity: 0 },
    animate: { scale: 1, opacity: 1, transition: springs.bouncy },
    exit: { scale: 0.6, opacity: 0, transition: { duration: 0.12, ease: easings.exit } },
  },
  /** One icon giving way to another. */
  swap: {
    initial: { scale: 0.5, opacity: 0, rotate: -40 },
    animate: { scale: 1, opacity: 1, rotate: 0, transition: springs.bouncy },
    exit: { scale: 0.5, opacity: 0, rotate: 40, transition: { duration: 0.12, ease: easings.exit } },
  },
} as const;
