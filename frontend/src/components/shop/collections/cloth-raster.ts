/**
 * Draws textured cloth straight into pixels. Browsers without graphics acceleration are slow at
 * bending pictures, so this does only what the cloth needs: a few triangles, one light, no depth.
 */

/** Pixels as 32-bit numbers with the colour already multiplied by its transparency. */
export interface Pixels {
  width: number;
  height: number;
  data: Int32Array;
}

export interface Corner {
  x: number;
  y: number;
  /** Place on the picture, in its own pixels. */
  u: number;
  v: number;
  /** 0 is black, 1 leaves the picture as it is. */
  light: number;
}

/**
 * Two channels are worked on at once, with weights out of 128 so every sum stays a whole 32-bit
 * number. That is what keeps this fast enough to redraw a full rail for every frame.
 */
const FULL = 128;
const PAIR = 0x00ff00ff;

/** Multiplies the four channels of one pixel by `amount` out of 128. */
const fade = (pixel: number, amount: number): number =>
  ((((pixel & PAIR) * amount) >>> 7) & PAIR) | ((((((pixel >>> 8) & PAIR) * amount) >>> 7) & PAIR) << 8);

export function toPremultiplied(image: ImageData): Pixels {
  const data = new Int32Array(image.data.buffer.slice(0));
  for (let i = 0; i < data.length; i++) {
    const alpha = data[i] >>> 24;
    if (alpha === 255 || alpha === 0) continue;
    data[i] = (fade(data[i], (alpha + 1) >> 1) & 0xffffff) | (alpha << 24);
  }
  return { width: image.width, height: image.height, data };
}

/** Canvas pictures store plain colour, so soft edges are divided by their transparency again. */
export function writePlain({ data }: Pixels, target: Int32Array) {
  target.set(data);
  for (let i = 0; i < data.length; i++) {
    const pixel = data[i];
    const alpha = pixel >>> 24;
    if (alpha === 0 || alpha === 255) continue;
    const red = Math.min(255, ((pixel & 255) * 255) / alpha) | 0;
    const green = Math.min(255, (((pixel >>> 8) & 255) * 255) / alpha) | 0;
    const blue = Math.min(255, (((pixel >>> 16) & 255) * 255) / alpha) | 0;
    target[i] = red | (green << 8) | (blue << 16) | (alpha << 24);
  }
}

/** Where a triangle's edge crosses a row, or NaN when it does not. */
const crossing = (p: Corner, q: Corner, y: number): number =>
  p.y > y === q.y > y ? NaN : p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x);

/**
 * Fills one triangle, reading smoothly between the picture's pixels. Triangles that share an edge
 * meet without a gap, and those turned away from the viewer are skipped.
 */
export function drawTriangle(target: Pixels, picture: Pixels, a: Corner, b: Corner, c: Corner) {
  const [abx, aby, acx, acy] = [b.x - a.x, b.y - a.y, c.x - a.x, c.y - a.y];
  const area = abx * acy - acx * aby;
  if (area <= 0.01) return;
  const across = (ab: number, ac: number) => (ab * acy - ac * aby) / area;
  const down = (ab: number, ac: number) => (ac * abx - ab * acx) / area;
  const ux = across(b.u - a.u, c.u - a.u);
  const uy = down(b.u - a.u, c.u - a.u);
  const vx = across(b.v - a.v, c.v - a.v);
  const vy = down(b.v - a.v, c.v - a.v);
  const lx = across(b.light - a.light, c.light - a.light);
  const ly = down(b.light - a.light, c.light - a.light);

  const top = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y) - 0.5));
  const bottom = Math.min(target.height, Math.ceil(Math.max(a.y, b.y, c.y) - 0.5));
  const stride = picture.width;
  // The picture is read one pixel to the right and below as well, so stop just short of its edge.
  const lastU = picture.width - 1.01;
  const lastV = picture.height - 1.01;
  const source = picture.data;
  const out = target.data;

  for (let y = top; y < bottom; y++) {
    const cy = y + 0.5;
    const [e1, e2, e3] = [crossing(a, b, cy), crossing(b, c, cy), crossing(c, a, cy)];
    // A row crosses exactly two edges; the third is NaN.
    const first = e1 === e1 ? e1 : e2;
    const second = e3 === e3 ? e3 : e2;
    const from = Math.max(0, Math.ceil(Math.min(first, second) - 0.5));
    const to = Math.min(target.width, Math.ceil(Math.max(first, second) - 0.5));
    if (!(from < to)) continue;
    const dx = from + 0.5 - a.x;
    const dy = cy - a.y;
    // Half a pixel back: a picture's first pixel is centred on 0.5.
    let u = a.u + ux * dx + uy * dy - 0.5;
    let v = a.v + vx * dx + vy * dy - 0.5;
    let light = (a.light + lx * dx + ly * dy) * FULL;
    const lightStep = lx * FULL;
    for (let i = y * target.width + from, end = y * target.width + to; i < end; i++) {
      const px = u < 0 ? 0 : u > lastU ? lastU : u;
      const py = v < 0 ? 0 : v > lastV ? lastV : v;
      const ix = px | 0;
      const iy = py | 0;
      const at = iy * stride + ix;
      const right = ((px - ix) * FULL) | 0;
      const below = ((py - iy) * FULL) | 0;
      const left = FULL - right;
      const above = FULL - below;
      const p = source[at];
      const q = source[at + 1];
      const r = source[at + stride];
      const s = source[at + stride + 1];
      const redBlue =
        (((((p & PAIR) * left + (q & PAIR) * right) >>> 7) & PAIR) * above +
          ((((r & PAIR) * left + (s & PAIR) * right) >>> 7) & PAIR) * below) >>> 7;
      const greenAlpha =
        (((((p >>> 8) & PAIR) * left + ((q >>> 8) & PAIR) * right) >>> 7) & PAIR) * above +
          ((((((r >>> 8) & PAIR) * left + ((s >>> 8) & PAIR) * right) >>> 7) & PAIR) * below);
      const alpha = greenAlpha >>> 23;
      if (alpha > 0) {
        const lit = light | 0;
        const green = (((greenAlpha >>> 7) & 255) * lit) >>> 7;
        const colour = ((((redBlue & PAIR) * lit) >>> 7) & PAIR) | (green << 8);
        out[i] =
          alpha > 251
            ? colour | 0xff000000
            : (colour | (alpha << 24)) + fade(out[i], (255 - alpha) >> 1);
      }
      u += ux;
      v += vx;
      light += lightStep;
    }
  }
}
