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

/** In milliseconds, as in motion.css. Leaving is always quicker than arriving. */
export const durations = { instant: 100, fast: 160, base: 240, slow: 360, grand: 500 } as const;

/** framer-motion counts in seconds. */
export const seconds = (name: keyof typeof durations): number => durations[name] / 1000;

/** Springs written as curves for CSS and the browser's own animations; older browsers get one that overshoots. */
export const SPRING_CURVES = {
  soft: "linear(0, 0.096, 0.294, 0.505, 0.685, 0.822, 0.915, 0.972, 1.003, 1.016, 1.02, 1.018, 1.014, 1.01, 1.006, 1.004, 1.002, 1.001, 1)",
  firm: "linear(0, 0.143, 0.428, 0.706, 0.911, 1.03, 1.078, 1.081, 1.061, 1.037, 1.016, 1.002, 0.995, 0.993, 0.994, 0.996, 0.998, 0.999, 1)",
} as const;
const OLDER_BROWSERS = "cubic-bezier(0.34, 1.56, 0.64, 1)";

export const springCurve = (name: keyof typeof SPRING_CURVES): string =>
  CSS.supports("transition-timing-function", "linear(0, 1)") ? SPRING_CURVES[name] : OLDER_BROWSERS;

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
  /** The dark layer behind a window. */
  backdrop: {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition: { duration: seconds("base") } },
    exit: { opacity: 0, transition: { duration: seconds("fast"), ease: easings.exit } },
  },
  /** A window. Give it `ref={growFromPress}` so it opens from the button that was pressed. */
  window: {
    initial: { opacity: 0, scale: 0.92 },
    animate: { opacity: 1, scale: 1, transition: springs.smooth },
    exit: { opacity: 0, scale: 0.96, transition: { duration: seconds("fast"), ease: easings.exit } },
  },
  /** Comes up from the bottom edge of a phone. */
  sheet: {
    initial: { y: "100%" },
    animate: { y: 0, transition: springs.smooth },
    exit: { y: "100%", transition: { duration: seconds("base"), ease: easings.exit } },
  },
  /** Opens and closes in place; the content fades a little behind the height. */
  unfold: {
    initial: { height: 0, opacity: 0 },
    animate: { height: "auto", opacity: 1, transition: { height: springs.smooth, opacity: { duration: seconds("base"), delay: 0.06 } } },
    exit: { height: 0, opacity: 0, transition: { duration: seconds("base"), ease: easings.settle } },
  },
} as const;

/** How far a sheet may be pulled past its place, and what counts as throwing it away. */
export const SHEET_ELASTIC = 0.08;
const THROW_SPEED = 500;
const THROW_SHARE = 0.35;
export const isThrownAway = (offset: number, speed: number, size: number): boolean => speed > THROW_SPEED || offset > size * THROW_SHARE;
