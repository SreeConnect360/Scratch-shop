import { useEffect } from "react";

const PRESSABLE = "a[href], button, [role='button'], [role='tab'], [role='menuitem'], summary, label:has(input[type='radio'], input[type='checkbox'])";
/** Things that move by themselves while dragged, or fill the screen, would only flicker. */
const SKIP = "[data-no-press], [data-sonner-toast], [disabled], [aria-disabled='true']";
const LARGE_AREA = 60_000;
const SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

/** Gold light that fills the pressed control from where the finger landed, clipped to its shape. */
function spreadLight(target: HTMLElement, box: DOMRect, x: number, y: number) {
  const clip = document.createElement("span");
  clip.className = "press-clip";
  clip.setAttribute("aria-hidden", "true");
  Object.assign(clip.style, {
    left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`,
    borderRadius: getComputedStyle(target).borderRadius,
  });
  const light = document.createElement("span");
  const reach = 2 * Math.hypot(Math.max(x - box.left, box.right - x), Math.max(y - box.top, box.bottom - y));
  Object.assign(light.style, { width: `${reach}px`, height: `${reach}px`, left: `${x - box.left - reach / 2}px`, top: `${y - box.top - reach / 2}px` });
  clip.append(light);
  document.body.append(clip);
  clip.addEventListener("animationend", (event) => event.target === clip && clip.remove());
}

/**
 * Every button and link answers a press the same way: it dips and springs back, light spreads
 * through it, and its icon gives a small hop. One listener does it, so new pages get it for free.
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
      target.animate([{ scale: 1 }, { scale: isLarge ? 0.985 : 0.93, offset: 0.3 }, { scale: 1 }], { duration: 420, easing: SPRING });
      spreadLight(target, box, event.clientX, event.clientY);
      if (isLarge) return;
      target.querySelectorAll(":scope svg").forEach((icon) =>
        icon.animate([{ translate: "0 0" }, { translate: "0 -4px", offset: 0.4 }, { translate: "0 0" }], { duration: 460, delay: 60, easing: SPRING }));
    };

    document.addEventListener("pointerdown", onPress, { passive: true });
    return () => document.removeEventListener("pointerdown", onPress);
  }, []);

  return null;
}
