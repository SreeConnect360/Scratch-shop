import { useEffect } from "react";
import { durations, easings, springCurve, toCssEasing } from "@/lib/motion";
import { rememberPress, shake } from "@/lib/motion-actions";
import { prefersReducedMotion } from "@/lib/utils";

const PRESSABLE = "a[href], button, [role='button'], [role='tab'], [role='menuitem'], summary, label:has(input[type='radio'], input[type='checkbox'])";
/** Things that move by themselves while dragged, or fill the screen, would only flicker. */
const SKIP = "[data-no-press], [data-sonner-toast], [disabled], [aria-disabled='true']";
const LARGE_AREA = 60_000;
/** Wider than high: gives way more in height than in width, like something soft. */
const PRESSED = { control: "0.97 0.92", icon: "0.88", large: "0.985" } as const;
const ICON_AREA = 3_600;

function depthOf(target: HTMLElement): string {
  const { width, height } = target.getBoundingClientRect();
  if (width * height > LARGE_AREA) return PRESSED.large;
  return width * height <= ICON_AREA && Math.abs(width - height) < 12 ? PRESSED.icon : PRESSED.control;
}

/**
 * Every button and link answers a press the same way: it gives way at once, stays down as long as the
 * finger does and springs back from wherever it is, with its icon following a moment later. A refused
 * form field shakes. One listener does it, so new pages get it for free.
 */
export function PressEffects() {
  useEffect(() => {
    let release: (() => void) | null = null;

    const onPress = (event: PointerEvent) => {
      rememberPress(event);
      release?.();
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(PRESSABLE) : null;
      if (!target || event.button !== 0 || target.closest(SKIP) || prefersReducedMotion()) return;
      const depth = depthOf(target);
      const press = target.animate([{ scale: depth }], { duration: durations.instant, easing: toCssEasing(easings.enter), fill: "forwards" });

      release = () => {
        release = null;
        // A quick tap still shows the whole press before it springs back.
        press.finished
          .then(() => {
            press.cancel();
            target.animate([{ scale: depth }, { scale: "1" }], { duration: durations.slow, easing: springCurve("firm") });
            if (depth === PRESSED.large) return;
            target.querySelectorAll("svg").forEach((icon) =>
              icon.animate([{ translate: "0 0" }, { translate: "0 -3px", offset: 0.35 }, { translate: "0 0" }], { duration: durations.slow, delay: 40, easing: springCurve("soft") }));
          })
          .catch(() => undefined); // The button left the page while it was held.
      };
    };
    const onRelease = () => release?.();
    const onRefused = (event: Event) => shake(event.target instanceof Element ? event.target : null);

    document.addEventListener("pointerdown", onPress, { capture: true, passive: true });
    window.addEventListener("pointerup", onRelease);
    window.addEventListener("pointercancel", onRelease);
    window.addEventListener("blur", onRelease);
    document.addEventListener("invalid", onRefused, true);
    return () => {
      document.removeEventListener("pointerdown", onPress, { capture: true });
      window.removeEventListener("pointerup", onRelease);
      window.removeEventListener("pointercancel", onRelease);
      window.removeEventListener("blur", onRelease);
      document.removeEventListener("invalid", onRefused, true);
    };
  }, []);

  return null;
}
