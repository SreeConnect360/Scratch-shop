import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  TubeGeometry,
  Vector3,
} from "three";

const COLUMNS = 40;
const ROWS = 48;

/** All heights are measured down from the point where the hook touches the rail. */
export const SHOULDER_Y = -0.3;
const SHOULDER_HALF_WIDTH = 0.7;
const HEM_FLARE = 0.05;
const HEM_Y = -2.32;
const NECK_HALF_WIDTH = 0.2;
const CUTOUT_TOP_Y = -0.24;
const CUTOUT_HEIGHT = 2.05;
const CUTOUT_MAX_WIDTH = 1.7;

/** Local height of the cloth's middle, used to centre it in the close-up. */
export const GARMENT_CENTRE_Y = (SHOULDER_Y + HEM_Y) / 2;

type Side = "front" | "back";

interface ClothPoint {
  x: number;
  y: number;
  /** Distance from the centre plane. */
  depth: number;
}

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

function clothPoint(u: number, v: number, side: Side): ClothPoint {
  const across = u * 2 - 1;
  const halfWidth = SHOULDER_HALF_WIDTH + HEM_FLARE * v;
  const x = across * halfWidth;
  const top = topEdge(across * SHOULDER_HALF_WIDTH, side);
  const hem = HEM_Y + Math.sin(u * 11) * 0.008;
  const edge = Math.pow(Math.max(0, 1 - across ** 2), 0.85);
  return {
    x,
    y: top + (hem - top) * v,
    depth: edge * (0.045 + 0.06 * v + folds(u, v, side)) + 0.002,
  };
}

function cutoutPoint(aspect: number) {
  const height = Math.min(CUTOUT_HEIGHT, CUTOUT_MAX_WIDTH / aspect);
  const width = height * aspect;
  return (u: number, v: number, side: Side): ClothPoint => ({
    x: (u - 0.5) * width,
    y: CUTOUT_TOP_Y - height * v,
    depth: Math.sin(u * Math.PI) * (0.03 + 0.03 * v + folds(u, v, side) * 0.5) + 0.002,
  });
}

function buildSheet(side: Side, pointAt: (u: number, v: number, side: Side) => ClothPoint) {
  const sign = side === "front" ? 1 : -1;
  const points = Array.from({ length: (ROWS + 1) * (COLUMNS + 1) }, (_, i) => {
    const u = (i % (COLUMNS + 1)) / COLUMNS;
    const v = Math.floor(i / (COLUMNS + 1)) / ROWS;
    return pointAt(u, v, side);
  });
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];

  const positions = points.flatMap((p) => [p.x, p.y, p.depth * sign]);
  // Flat projection, so the photo is never stretched by the cut of the cloth.
  const uvs = points.flatMap((p) => {
    const across = (p.x - minX) / (maxX - minX);
    return [side === "front" ? across : 1 - across, (p.y - minY) / (maxY - minY)];
  });
  const indices = Array.from({ length: ROWS * COLUMNS }, (_, i) => {
    const a = Math.floor(i / COLUMNS) * (COLUMNS + 1) + (i % COLUMNS);
    const [b, c, d] = [a + 1, a + COLUMNS + 1, a + COLUMNS + 2];
    return side === "front" ? [a, c, b, b, c, d] : [a, b, c, b, d, c];
  }).flat();

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export interface ClothGeometry {
  front: BufferGeometry;
  back: BufferGeometry;
}

/** Cloth cut to a garment outline, or a plain sheet when the photo brings its own outline. */
export function createClothGeometry(cutoutAspect: number | null): ClothGeometry {
  const pointAt = cutoutAspect ? cutoutPoint(cutoutAspect) : clothPoint;
  return { front: buildSheet("front", pointAt), back: buildSheet("back", pointAt) };
}

export function createHangerGeometry() {
  const shoulders = new CatmullRomCurve3(
    [-0.5, -0.36, -0.18, 0, 0.18, 0.36, 0.5].map(
      (x) => new Vector3(x, SHOULDER_Y - hangerDrop(x), 0),
    ),
  );
  const hook = new CatmullRomCurve3([
    new Vector3(-0.06, -0.09, 0),
    new Vector3(-0.065, -0.01, 0),
    new Vector3(0, 0.035, 0),
    new Vector3(0.065, -0.02, 0),
    new Vector3(0.045, -0.1, 0),
    new Vector3(0, -0.16, 0),
    new Vector3(0, SHOULDER_Y, 0),
  ]);
  return {
    wood: new TubeGeometry(shoulders, 40, 0.034, 12),
    hook: new TubeGeometry(hook, 48, 0.0095, 8),
  };
}
