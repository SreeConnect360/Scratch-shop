/** Layout and motion maths for the rail. World units; no three.js here so it stays testable. */

export const MIN_GAP = 0.62;
export const MAX_GAP = 1.2;
/** How far the neighbours move aside when a garment turns to face you. */
export const SPREAD = 0.5;
/** Give at the ends of the rail, so a drag always moves something. */
export const END_SLACK = 0.5;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function railGap(count: number, viewWidth: number): number {
  return clamp((viewWidth * 0.86) / Math.max(count, 1), MIN_GAP, MAX_GAP);
}

/** Resting x of a garment before the rail is slid. */
export function slotX(index: number, count: number, gap: number): number {
  return (index - (count - 1) / 2) * gap;
}

/** Furthest the rail may rest from centre. Zero when everything fits on screen. */
export function maxOffset(count: number, gap: number, viewWidth: number): number {
  const overflow = (count - 1) * gap + 1.4 - viewWidth;
  return Math.max(0, overflow / 2);
}

export function clampOffset(offset: number, limit: number, slack = 0): number {
  return clamp(offset, -limit - slack, limit + slack);
}

/** Which garment is under a world x, or null when the pointer is past the ends. */
export function indexAt(x: number, offset: number, count: number, gap: number): number | null {
  const index = Math.round((x - offset) / gap + (count - 1) / 2);
  return index >= 0 && index < count ? index : null;
}

/** The rail bows very slightly, dropping towards both ends. */
export function railY(x: number): number {
  return -0.006 * x * x;
}

/** Sideways shift from every opened neighbour. `open` holds 0..1 per garment. */
export function spreadShift(index: number, open: readonly number[]): number {
  return open.reduce((sum, amount, i) => sum + amount * SPREAD * Math.sign(index - i), 0);
}
