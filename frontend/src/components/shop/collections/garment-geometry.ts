import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  TubeGeometry,
  Vector3,
} from "three";
import { HANGER_POINTS, HOOK_POINTS, clothShape, type ClothShape, type Side } from "./cloth-shape";

const COLUMNS = 40;
const ROWS = 48;

function buildSheet(side: Side, pointAt: ClothShape) {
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

export function createClothGeometry(cutoutAspect: number | null): ClothGeometry {
  const pointAt = clothShape(cutoutAspect);
  return { front: buildSheet("front", pointAt), back: buildSheet("back", pointAt) };
}

export function createHangerGeometry() {
  const shoulders = new CatmullRomCurve3(HANGER_POINTS.map((p) => new Vector3(...p)));
  const hook = new CatmullRomCurve3(HOOK_POINTS.map((p) => new Vector3(...p)));
  return {
    wood: new TubeGeometry(shoulders, 40, 0.034, 12),
    hook: new TubeGeometry(hook, 48, 0.0095, 8),
  };
}
