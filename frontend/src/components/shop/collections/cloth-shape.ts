/**
 * The cut of the cloth and hanger, shared by the 3D scene and the plain canvas drawing.
 * All heights are measured down from the point where the hook touches the rail.
 */
export const SHOULDER_Y = -0.3;
export const CUTOUT_TOP_Y = -0.24;
const SHOULDER_HALF_WIDTH = 0.7;
const HEM_FLARE = 0.05;
const HEM_Y = -2.32;
const NECK_HALF_WIDTH = 0.2;
const CUTOUT_HEIGHT = 2.05;
const CUTOUT_MAX_WIDTH = 1.7;

/** Local height of the cloth's middle, used to centre it in the close-up. */
export const GARMENT_CENTRE_Y = (SHOULDER_Y + HEM_Y) / 2;

export type Side = "front" | "back";
export type Point3 = readonly [x: number, y: number, z: number];

export interface ClothPoint {
  x: number;
  y: number;
  /** Distance from the centre plane. */
  depth: number;
}

export type ClothShape = (u: number, v: number, side: Side) => ClothPoint;

function hangerDrop(x: number): number {
  return 0.17 * Math.pow(Math.abs(x) / 0.62, 1.35);
}

/** Top edge of the cloth: a scooped neckline, then the slope of the hanger. */
function topEdge(x: number, side: Side): number {
  const distance = Math.abs(x);
  const neck = Math.max(0, 1 - (distance / NECK_HALF_WIDTH) ** 2);
  const pastHanger = Math.max(0, distance - 0.58) / 0.12;
  const scoop = side === "front" ? 0.17 : 0.05;
  return SHOULDER_Y + 0.045 - hangerDrop(x) - neck * scoop - pastHanger ** 2 * 0.05;
}

/** Soft vertical folds that grow towards the hem. */
function folds(u: number, v: number, side: Side): number {
  const phase = side === "front" ? 0 : 1.9;
  const wave = Math.sin(u * 15 + phase + v * 0.9) * 0.6 + Math.sin(u * 27 + phase * 2) * 0.25;
  return wave * 0.026 * (0.15 + v);
}

function sewnCloth(u: number, v: number, side: Side): ClothPoint {
  const across = u * 2 - 1;
  const halfWidth = SHOULDER_HALF_WIDTH + HEM_FLARE * v;
  const top = topEdge(across * SHOULDER_HALF_WIDTH, side);
  const hem = HEM_Y + Math.sin(u * 11) * 0.008;
  const edge = Math.pow(Math.max(0, 1 - across ** 2), 0.85);
  return {
    x: across * halfWidth,
    y: top + (hem - top) * v,
    depth: edge * (0.045 + 0.06 * v + folds(u, v, side)) + 0.002,
  };
}

function cutoutCloth(aspect: number): ClothShape {
  const height = Math.min(CUTOUT_HEIGHT, CUTOUT_MAX_WIDTH / aspect);
  const width = height * aspect;
  return (u, v, side) => ({
    x: (u - 0.5) * width,
    y: CUTOUT_TOP_Y - height * v,
    depth: Math.sin(u * Math.PI) * (0.03 + 0.03 * v + folds(u, v, side) * 0.5) + 0.002,
  });
}

/** Cloth cut to a garment outline, or a plain sheet when the photo brings its own outline. */
export function clothShape(cutoutAspect: number | null): ClothShape {
  return cutoutAspect ? cutoutCloth(cutoutAspect) : sewnCloth;
}

export const HANGER_POINTS: readonly Point3[] = [-0.5, -0.36, -0.18, 0, 0.18, 0.36, 0.5].map(
  (x): Point3 => [x, SHOULDER_Y - hangerDrop(x), 0],
);

export const HOOK_POINTS: readonly Point3[] = [
  [-0.06, -0.09, 0],
  [-0.065, -0.01, 0],
  [0, 0.035, 0],
  [0.065, -0.02, 0],
  [0.045, -0.1, 0],
  [0, -0.16, 0],
  [0, SHOULDER_Y, 0],
];

/** How far the cloth trails behind the hanger at a point: the lower it hangs, the further. */
export function swayDepth(x: number, y: number, sway: number): number {
  const hang = Math.max(0, -y - 0.3);
  return sway * hang * (hang * 0.32 + Math.sin(x * 5 + y * 2) * 0.12);
}
