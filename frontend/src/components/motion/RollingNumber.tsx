import { AnimatePresence, motion } from "framer-motion";
import { useRef } from "react";
import { easings, seconds, springs } from "@/lib/motion";

/** A quantity that rolls up when it grows and down when it shrinks. */
export function RollingNumber({ value }: { value: number }) {
  const shown = useRef({ value, direction: 1 });
  if (shown.current.value !== value) shown.current = { value, direction: value > shown.current.value ? 1 : -1 };
  const { direction } = shown.current;
  return (
    <span className="relative inline-flex overflow-hidden tabular-nums">
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.span
          key={value}
          custom={direction}
          variants={{
            enter: (way: number) => ({ y: `${way * 90}%`, opacity: 0 }),
            rest: { y: 0, opacity: 1, transition: springs.snappy },
            leave: (way: number) => ({ y: `${way * -90}%`, opacity: 0, transition: { duration: seconds("instant"), ease: easings.exit } }),
          }}
          initial="enter"
          animate="rest"
          exit="leave"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
