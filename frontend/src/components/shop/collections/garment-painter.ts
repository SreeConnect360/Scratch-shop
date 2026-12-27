import {
  HANGER_POINTS,
  HOOK_POINTS,
  clothShape,
  type ClothShape,
  type Point3,
  type Side,
} from "./cloth-shape";
import { drawTriangle, toPremultiplied, writePlain, type Corner, type Pixels } from "./cloth-raster";
import { createCanvas, type GarmentPhotos } from "./garment-photos";
import type { GarmentPose } from "./rail-motion";
import {
  clothToWorld,
  facing,
  garmentToWorld,
  project,
  tagToWorld,
  type Lens,
  type ScreenPoint,
} from "./rail-projection";

type Context = CanvasRenderingContext2D;

const COLUMNS = 18;
const ROWS = 4;
/** The inside of the cloth only shows at the neck, so only this much of it is drawn. */
const NECK_PART = 0.2;
const INSIDE_LIGHT = 0.72;
const OUTLINE_STEPS = 48;
/**
 * Copies of each photo from wide to narrow. A side-on garment is squeezed to a few dozen pixels
 * across but keeps its height, so the narrow copies stay tall.
 */
const PRINT_SIZES = [
  { width: 768, height: 1024 },
  { width: 384, height: 512 },
  { width: 192, height: 512 },
  { width: 96, height: 512 },
];
/** Bare margin around the cloth, so its soft edge is never cut off. */
const MARGIN = 0.015;
const TAG_SIZE = { width: 0.165, height: 0.23 };
const LIGHT: Point3 = [-0.349, 0.465, 0.814];
const AMBIENT = 0.5;
const DIFFUSE = 0.58;
/** Height on the cloth where the folds are read for shading. */
const SHADE_AT = 0.65;

interface ClothSheet {
  side: Side;
  /** The photo cut to the garment's outline, in the smallest copy that is still sharp. */
  printFor: (screenWidth: number) => Pixels;
}

export interface PaintedGarment {
  shape: ClothShape;
  bounds: { left: number; right: number; top: number; bottom: number };
  sheets: ClothSheet[];
  inside: ClothSheet | null;
  tag: HTMLCanvasElement;
}

const steps = (count: number) => Array.from({ length: count + 1 }, (_, i) => i / count);

function measure(shape: ClothShape): PaintedGarment["bounds"] {
  const points = (["front", "back"] as const).flatMap((side) =>
    steps(OUTLINE_STEPS).flatMap((t) => [shape(t, 0, side), shape(t, 1, side), shape(1, t, side)]),
  );
  const right = Math.max(...points.map((p) => p.x)) + MARGIN;
  return {
    left: -right,
    right,
    top: Math.max(...points.map((p) => p.y)) + MARGIN,
    bottom: Math.min(...points.map((p) => p.y)) - MARGIN,
  };
}

/** Cuts a photo (or plain cloth) to the outline of the garment. */
function cutCloth(
  fill: HTMLCanvasElement | string,
  { shape, bounds }: Pick<PaintedGarment, "shape" | "bounds">,
  side: Side,
  isSewn: boolean,
): HTMLCanvasElement {
  const { canvas, context } = createCanvas(PRINT_SIZES[0].width, PRINT_SIZES[0].height);
  const { width, height } = canvas;
  // The back is seen from behind, so its left is the wearer's right.
  const mirror = side === "front" ? 1 : -1;
  const place = (u: number, v: number) => {
    const point = shape(u, v, side);
    const across = (point.x * mirror - bounds.left) / (bounds.right - bounds.left);
    return [across * width, ((bounds.top - point.y) / (bounds.top - bounds.bottom)) * height] as const;
  };
  if (isSewn) {
    const line = steps(OUTLINE_STEPS);
    const back = [...line].reverse();
    context.beginPath();
    [
      ...line.map((t) => place(t, 0)),
      ...line.map((t) => place(1, t)),
      ...back.map((t) => place(t, 1)),
      ...back.map((t) => place(0, t)),
    ].forEach(([x, y]) => context.lineTo(x, y));
    context.closePath();
    context.clip();
  }
  if (typeof fill === "string") {
    context.fillStyle = fill;
    context.fillRect(0, 0, width, height);
  } else {
    context.imageSmoothingQuality = "high";
    context.drawImage(fill, 0, 0, width, height);
  }
  return canvas;
}

/** Each copy is made the first time it is needed. */
function makePrints(source: HTMLCanvasElement): ClothSheet["printFor"] {
  const made = new Map<number, Pixels>();
  return (screenWidth) => {
    const fitting = PRINT_SIZES.filter(({ width }) => width >= screenWidth * 0.9);
    const { width, height } = fitting[fitting.length - 1] ?? PRINT_SIZES[0];
    const known = made.get(width);
    if (known) return known;
    const { canvas, context } = createCanvas(width, height);
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, width, height);
    const pixels = toPremultiplied(context.getImageData(0, 0, canvas.width, canvas.height));
    made.set(width, pixels);
    return pixels;
  };
}

/** Prepares everything that does not change while the garment moves. */
export function prepareGarment(
  photos: GarmentPhotos | null,
  tag: HTMLCanvasElement,
  plainCloth: string,
): PaintedGarment {
  const aspect = photos?.cutoutAspect ?? null;
  const isSewn = aspect === null;
  const shape = clothShape(aspect);
  const cut = { shape, bounds: measure(shape) };
  const lining = photos?.lining ?? plainCloth;
  const sheet = (side: Side, fill: HTMLCanvasElement | string): ClothSheet => ({
    side,
    printFor: makePrints(cutCloth(fill, cut, side, isSewn)),
  });
  return {
    ...cut,
    sheets: [sheet("front", photos?.front ?? lining), sheet("back", photos?.back ?? lining)],
    inside: isSewn ? sheet("back", lining) : null,
    tag,
  };
}

function depthAt({ shape, bounds }: PaintedGarment, side: Side, x: number, y: number): number {
  const v = (bounds.top - y) / (bounds.top - bounds.bottom);
  const half = shape(1, v, side).x;
  const u = Math.min(1, Math.max(0, x / half / 2 + 0.5));
  return shape(u, v, side).depth * (side === "front" ? 1 : -1);
}

/** How bright each column of the cloth is, from the way its folds face the light. */
function lightAt(garment: PaintedGarment, side: Side, pose: GarmentPose, x: number): number {
  const { bounds } = garment;
  const y = bounds.top + (bounds.bottom - bounds.top) * SHADE_AT;
  const reach = (bounds.right - bounds.left) / COLUMNS / 2;
  const slope =
    (depthAt(garment, side, x + reach, y) - depthAt(garment, side, x - reach, y)) / (reach * 2);
  const length = Math.hypot(slope, 1);
  const outward = side === "front" ? 1 : -1;
  const [nx, , nz] = facing(pose, [(-slope * outward) / length, 0, outward / length]);
  return Math.min(1, AMBIENT + DIFFUSE * Math.max(0, nx * LIGHT[0] + nz * LIGHT[2] + 0.12));
}

/** Draws one sheet of cloth: its outside, or the inside of the part around the neck. */
function drawSheet(
  target: Pixels,
  origin: { left: number; top: number },
  lens: Lens,
  garment: PaintedGarment,
  { side, printFor }: ClothSheet,
  pose: GarmentPose,
  isInside: boolean,
) {
  const { bounds } = garment;
  const mirror = side === "front" ? 1 : -1;
  const part = isInside ? NECK_PART : 1;
  const middleY = (bounds.top + bounds.bottom) / 2;
  const edge = (x: number) => project(lens, clothToWorld(pose, [x, middleY, 0])).x;
  const picture = printFor(Math.abs(edge(bounds.right) - edge(bounds.left)));

  const grid = steps(COLUMNS).map((across) => {
    const x = (bounds.left + (bounds.right - bounds.left) * across) * mirror;
    const light = lightAt(garment, side, pose, x) * (isInside ? INSIDE_LIGHT : 1);
    return steps(ROWS).map((down): Corner => {
      const y = bounds.top + (bounds.bottom - bounds.top) * part * down;
      const point = project(lens, clothToWorld(pose, [x, y, depthAt(garment, side, x, y)]));
      return {
        x: point.x - origin.left,
        y: point.y - origin.top,
        u: across * picture.width,
        v: down * part * picture.height,
        light,
      };
    });
  });
  for (let column = 0; column < COLUMNS; column++) {
    for (let row = 0; row < ROWS; row++) {
      const [a, b] = [grid[column][row], grid[column + 1][row]];
      const [c, d] = [grid[column][row + 1], grid[column + 1][row + 1]];
      // The inside is the same cloth seen from the other face.
      const [first, second] = isInside ? [[a, c, b], [b, c, d]] : [[a, b, c], [b, d, c]];
      drawTriangle(target, picture, first[0], first[1], first[2]);
      drawTriangle(target, picture, second[0], second[1], second[2]);
    }
  }
}

/** Scratch space for one garment, kept between frames and grown when a garment needs more. */
export interface Workbench {
  canvas: HTMLCanvasElement;
  context: Context;
}

type Box = ReturnType<typeof garmentBox>;

/** Fills a layer of cloth pixel by pixel, then lays it on the page's canvas. */
function layCloth(context: Context, bench: Workbench, box: Box, height: number, draw: (target: Pixels) => void) {
  const { left, top, width } = box;
  if (bench.canvas.width < width) bench.canvas.width = width;
  if (bench.canvas.height < height) bench.canvas.height = height;
  const target: Pixels = { width, height, data: new Int32Array(width * height) };
  draw(target);
  const image = bench.context.createImageData(width, height);
  writePlain(target, new Int32Array(image.data.buffer));
  bench.context.putImageData(image, 0, 0);
  context.drawImage(bench.canvas, 0, 0, width, height, left, top, width, height);
}

export function strokeTube(
  context: Context,
  points: readonly ScreenPoint[],
  radius: number,
  layers: readonly { colour: string; width: number; rise: number }[],
) {
  const scale = points[Math.floor(points.length / 2)].scale * radius;
  context.lineCap = "round";
  context.lineJoin = "round";
  layers.forEach(({ colour, width, rise }) => {
    context.beginPath();
    points.forEach((point, i) => {
      const y = point.y - rise * scale;
      const next = points[i + 1];
      if (i === 0) context.moveTo(point.x, y);
      else if (!next) context.lineTo(point.x, y);
      else context.quadraticCurveTo(point.x, y, (point.x + next.x) / 2, (y + next.y - rise * scale) / 2);
    });
    context.strokeStyle = colour;
    context.lineWidth = Math.max(0.6, scale * 2 * width);
    context.stroke();
  });
}

const WOOD = [
  { colour: "#6f4a29", width: 1, rise: 0 },
  { colour: "#a8743f", width: 0.7, rise: 0.12 },
  { colour: "#d7a873", width: 0.22, rise: 0.4 },
];
const STEEL = [
  { colour: "#74787f", width: 1.15, rise: 0 },
  { colour: "#dfe2e6", width: 0.55, rise: 0.15 },
];

/** Draws one garment: hook, inside of the cloth, hanger, cloth, then price tag. */
export function paintGarment(
  context: Context,
  bench: Workbench,
  lens: Lens,
  garment: PaintedGarment,
  pose: GarmentPose,
) {
  const box = garmentBox(lens, garment, pose, context.canvas);
  if (box.width <= 0 || box.height <= 0) return;
  const place = (points: readonly Point3[]) =>
    points.map((point) => project(lens, garmentToWorld(pose, point)));
  strokeTube(context, place(HOOK_POINTS), 0.0095, STEEL);
  const { inside } = garment;
  if (inside) {
    const height = Math.min(box.height, Math.ceil(box.height * (NECK_PART + 0.12)));
    layCloth(context, bench, box, height, (target) =>
      garment.sheets.forEach(({ side }) =>
        drawSheet(target, box, lens, garment, { ...inside, side }, pose, true),
      ),
    );
  }
  strokeTube(context, place(HANGER_POINTS), 0.03, WOOD);
  const farFirst = garment.sheets
    .map((sheet) => ({ sheet, towards: facing(pose, [0, 0, sheet.side === "front" ? 1 : -1])[2] }))
    .sort((a, b) => a.towards - b.towards);
  layCloth(context, bench, box, box.height, (target) =>
    farFirst.forEach(({ sheet }) => drawSheet(target, box, lens, garment, sheet, pose, false)),
  );
  drawTag(context, lens, garment.tag, pose);
}

function drawTag(context: Context, lens: Lens, tag: HTMLCanvasElement, pose: GarmentPose) {
  if (pose.tag.scale < 0.02) return;
  const { width, height } = TAG_SIZE;
  const corner = (x: number, y: number) => project(lens, tagToWorld(pose, [x, y, 0]));
  const [origin, across, down] = [corner(-width / 2, 0), corner(width / 2, 0), corner(-width / 2, -height)];
  context.setTransform(
    (across.x - origin.x) / tag.width,
    (across.y - origin.y) / tag.width,
    (down.x - origin.x) / tag.height,
    (down.y - origin.y) / tag.height,
    origin.x,
    origin.y,
  );
  context.drawImage(tag, 0, 0);
  context.setTransform(1, 0, 0, 1, 0, 0);
}

/** The visible area a garment can cover, in whole pixels. */
function garmentBox(
  lens: Lens,
  { bounds }: PaintedGarment,
  pose: GarmentPose,
  page: { width: number; height: number },
) {
  const corners = [bounds.left, 0, bounds.right].flatMap((x) =>
    [bounds.top, (bounds.top + bounds.bottom) / 2, bounds.bottom].flatMap((y) =>
      [-0.14, 0.14].map((z) => project(lens, clothToWorld(pose, [x, y, z]))),
    ),
  );
  const pad = 6;
  const xs = corners.map((point) => point.x);
  const ys = corners.map((point) => point.y);
  const left = Math.max(0, Math.floor(Math.min(...xs) - pad));
  const top = Math.max(0, Math.floor(Math.min(...ys) - pad));
  return {
    left,
    top,
    width: Math.min(page.width, Math.ceil(Math.max(...xs) + pad)) - left,
    height: Math.min(page.height, Math.ceil(Math.max(...ys) + pad)) - top,
  };
}
