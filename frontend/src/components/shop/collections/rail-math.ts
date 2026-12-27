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

/** Half the width of a garment facing you, and of one hanging side-on. */
const FACING_HALF_WIDTH = 0.74;
const SIDE_HALF_WIDTH = 0.3;
/** Height of the cloth, from hook to hem, around the middle of the view. */
const CLOTH_TOP = 1.34;
const CLOTH_BOTTOM = -0.98;

/** On phones the rail travels until the first and the last garment have each reached the middle. */
export function centringLimit(count: number, gap: number): number {
  return ((count - 1) / 2) * gap;
}

/** The garment nearest the middle of the view. */
export function centredIndex(offset: number, count: number, gap: number): number {
  return clamp(Math.round((count - 1) / 2 - offset / gap), 0, count - 1);
}

/** Where the rail rests with this garment in the middle. */
export function centringOffset(index: number, count: number, gap: number): number {
  return -slotX(index, count, gap);
}

interface RailTap {
  x: number;
  y: number;
  offset: number;
  count: number;
  gap: number;
  /** The garment facing you, if one is. */
  facing: number | null;
}

/** The garment whose cloth is under the finger, or null for the empty space around it. */
export function garmentUnder({ x, y, offset, count, gap, facing }: RailTap): number | null {
  if (y > CLOTH_TOP || y < CLOTH_BOTTOM) return null;
  const distanceTo = (index: number) =>
    Math.abs(x - offset - slotX(index, count, gap) - (facing === null ? 0 : SPREAD * Math.sign(index - facing)));
  if (facing !== null && distanceTo(facing) <= FACING_HALF_WIDTH) return facing;
  const nearest = Array.from({ length: count }, (_, index) => index).reduce(
    (best, index) => (distanceTo(index) < distanceTo(best) ? index : best),
    0,
  );
  return distanceTo(nearest) <= SIDE_HALF_WIDTH ? nearest : null;
}
