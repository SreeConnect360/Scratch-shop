import { useEffect } from "react";
import { PRESS_EASING } from "@/lib/motion";

const PRESSABLE = "a[href], button, [role='button'], [role='tab'], [role='menuitem'], summary, label:has(input[type='radio'], input[type='checkbox'])";
/** Things that move by themselves while dragged, or fill the screen, would only flicker. */
const SKIP = "[data-no-press], [data-sonner-toast], [disabled], [aria-disabled='true']";
const LARGE_AREA = 60_000;

/**
 * Every button and link answers a press the same way: it dips and springs back, and its
 * icon gives a small hop. One listener does it, so new pages get it for free.
 */
export function PressEffects() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const onPress = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(PRESSABLE) : null;
      if (!target || event.button !== 0 || target.closest(SKIP)) return;
      const box = target.getBoundingClientRect();
      const isLarge = box.width * box.height > LARGE_AREA;
      // `scale` is its own property, so this never fights with a transform the control already has.
      target.animate([{ scale: 1 }, { scale: isLarge ? 0.985 : 0.93, offset: 0.3 }, { scale: 1 }], { duration: 420, easing: PRESS_EASING });
      if (isLarge) return;
      target.querySelectorAll(":scope svg").forEach((icon) =>
        icon.animate([{ translate: "0 0" }, { translate: "0 -4px", offset: 0.4 }, { translate: "0 0" }], { duration: 460, delay: 60, easing: PRESS_EASING }));
    };

    document.addEventListener("pointerdown", onPress, { passive: true });
    return () => document.removeEventListener("pointerdown", onPress);
  }, []);

  return null;
}
