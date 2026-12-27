import { durations, easings, springCurve, toCssEasing } from "./motion";
import { prefersReducedMotion } from "./utils";

/** Movements started by something that happened, run by the browser itself so React has nothing to redraw. */

const PRESS_COUNTS_MS = 1000;
let lastPress: { x: number; y: number; at: number } | null = null;

export function rememberPress({ clientX, clientY }: PointerEvent): void {
  lastPress = { x: clientX, y: clientY, at: performance.now() };
}

/** Use as `ref` on a window that opens centred: it then grows out of the button that was pressed. */
export function growFromPress(element: HTMLElement | null): void {
  // Opened with the keyboard or by itself: growing from its own middle is right.
  if (!element || !lastPress || performance.now() - lastPress.at > PRESS_COUNTS_MS) return;
  // The box may already be scaled down, but its middle stays where it is.
  const box = element.getBoundingClientRect();
  const left = box.left + (box.width - element.offsetWidth) / 2;
  const top = box.top + (box.height - element.offsetHeight) / 2;
  element.style.transformOrigin = `${lastPress.x - left}px ${lastPress.y - top}px`;
}

/** "No": for a refused payment or a missing choice. */
export function shake(element: Element | null | undefined): void {
  if (!element || prefersReducedMotion()) return;
  element.animate(
    ["0", "-7px", "6px", "-4px", "2px", "0"].map((x) => ({ translate: `${x} 0` })),
    { duration: durations.slow, easing: toCssEasing(easings.settle) },
  );
}

/** The photo of the product page's gallery that is on screen now. */
export function shownPhoto(): HTMLImageElement | undefined {
  const track = document.querySelector<HTMLElement>("[data-gallery]");
  if (!track?.clientWidth) return undefined;
  return track.children[Math.round(track.scrollLeft / track.clientWidth)]?.querySelector("img") ?? undefined;
}

const BAG = "[data-bag]";
const FLIGHT_MS = 480;

function visibleBag(): Element | undefined {
  return Array.from(document.querySelectorAll(BAG)).find((bag) => {
    const { width, top, bottom } = bag.getBoundingClientRect();
    return width > 0 && bottom > 0 && top < window.innerHeight && getComputedStyle(bag).visibility !== "hidden";
  });
}

/**
 * Sends a small copy of the photo to the bag on a curve: sideways at an even pace while it falls or
 * rises ever faster. Does nothing where no bag is on screen.
 */
export function flyToBag(photo: HTMLImageElement | null | undefined): void {
  const bag = visibleBag();
  if (!photo || !bag || prefersReducedMotion()) return;
  const from = photo.getBoundingClientRect();
  const to = bag.getBoundingClientRect();
  if (from.width === 0) return;
  const size = Math.min(from.width, 120);
  const height = Math.min(from.height, 160);
  const startX = from.left + (from.width - size) / 2;
  const startY = Math.max(from.top, 0) + (Math.min(from.height, window.innerHeight) - height) / 2;

  const across = document.createElement("div");
  across.setAttribute("aria-hidden", "true");
  across.style.cssText = `position:fixed;left:${startX}px;top:${startY}px;width:${size}px;height:${height}px;z-index:145;pointer-events:none`;
  const copy = document.createElement("img");
  copy.src = photo.currentSrc || photo.src;
  copy.alt = "";
  copy.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:16px;box-shadow:var(--depth-2)";
  across.append(copy);
  document.body.append(across);

  const x = to.left + to.width / 2 - (startX + size / 2);
  const y = to.top + to.height / 2 - (startY + height / 2);
  copy.animate(
    [{ translate: "0 0", scale: 1, opacity: 1 }, { opacity: 1, offset: 0.75 }, { translate: `0 ${y}px`, scale: 0.15, opacity: 0.2 }],
    { duration: FLIGHT_MS, easing: "cubic-bezier(0.55, 0, 0.8, 0.5)", fill: "forwards" },
  );
  const flight = across.animate([{ translate: "0 0" }, { translate: `${x}px 0` }], { duration: FLIGHT_MS, easing: "cubic-bezier(0.3, 0.2, 0.5, 1)", fill: "forwards" });
  flight.finished
    .then(() => bag.animate([{ scale: 1 }, { scale: 1.18, offset: 0.35 }, { scale: 1 }], { duration: durations.slow, easing: springCurve("soft") }))
    .catch(() => undefined) // Cancelled when the page goes away.
    .finally(() => across.remove());
}
