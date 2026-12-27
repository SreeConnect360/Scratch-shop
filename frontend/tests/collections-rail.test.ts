import assert from "node:assert/strict";
import { drawTriangle, writePlain } from "../src/components/shop/collections/cloth-raster";
import { createRailController } from "../src/components/shop/collections/rail-controller";
import { RESTING_RAIL, advanceRail } from "../src/components/shop/collections/rail-motion";
import { createLens, paintOrder, project } from "../src/components/shop/collections/rail-projection";
import { test } from "node:test";
import {
  clampOffset,
  indexAt,
  maxOffset,
  railGap,
  slotX,
  spreadShift,
} from "../src/components/shop/collections/rail-math";
import {
  MAX_RAIL_ITEMS,
  getRailPrice,
  getRecordedSizes,
  selectRailProducts,
} from "../src/components/shop/collections/rail-products";

const piece = (id: string, extra = {}) => ({
  id,
  name: id,
  image: `${id}.jpg`,
  price: "₹1,000",
  ...extra,
});

const collection = (productIds: string[]) => ({ id: "a", name: "A", productIds });

test("hangs a collection's products once each, in the admin's order", () => {
  const rail = selectRailProducts(collection(["p2", "p1", "p2"]), [
    piece("p1"),
    piece("p2"),
    piece("p3"),
  ]);
  assert.deepEqual(
    rail.map((p) => p.id),
    ["p2", "p1"],
  );
});

test("skips products that are unpublished or have no photo, and caps the rail", () => {
  const ids = Array.from({ length: 40 }, (_, i) => `p${i}`);
  const products = ids.slice(1).map((id) => piece(id, id === "p1" ? { image: "" } : {}));
  const rail = selectRailProducts(collection(ids), products);
  assert.equal(rail.length, MAX_RAIL_ITEMS);
  assert.equal(rail[0].id, "p2");
});

test("only offers a reverse side when there is a second, different photo", () => {
  const [one, two] = selectRailProducts(collection(["p1", "p2"]), [
    piece("p1", { images: ["p1.jpg"] }),
    piece("p2", { images: ["p2.jpg", "back.jpg"] }),
  ]);
  assert.equal(one.reverseImage, null);
  assert.equal(two.reverseImage, "back.jpg");
});

test("prices a piece the way the product cards do", () => {
  assert.deepEqual(getRailPrice({ price: "999", originalPrice: "2,499" }), {
    price: "₹999",
    originalPrice: "₹2,499",
  });
  assert.deepEqual(getRailPrice({ price: "₹1,000", discount: 10 }), {
    price: "₹900",
    originalPrice: "₹1,000",
  });
  assert.deepEqual(getRailPrice({ price: "₹1,000" }), { price: "₹1,000", originalPrice: null });
});

test("lists only sizes the admin recorded, and marks zero stock as unavailable", () => {
  assert.deepEqual(getRecordedSizes({ sizes: ["M", "L", "XL"], stockPerSize: { M: 6, L: 0 } }), [
    { name: "M", available: true },
    { name: "L", available: false },
  ]);
  assert.deepEqual(getRecordedSizes({ sizes: ["S", "M", "L"], stockPerSize: {} }), []);
});

test("finds the garment under the pointer, including on a slid rail", () => {
  const gap = railGap(7, 9);
  assert.equal(indexAt(slotX(5, 7, gap), 0, 7, gap), 5);
  assert.equal(indexAt(slotX(5, 7, gap) + 1.3, 1.3, 7, gap), 5);
  assert.equal(indexAt(50, 0, 7, gap), null);
});

test("lets a phone-width rail slide to its ends and pins one that fits", () => {
  const gap = railGap(7, 3);
  const limit = maxOffset(7, gap, 3);
  assert.ok(limit > 0);
  assert.equal(clampOffset(99, limit), limit);
  assert.equal(maxOffset(3, railGap(3, 9), 9), 0);
});

test("moves neighbours away from an opened garment and leaves it in place", () => {
  const open = [0, 1, 0];
  assert.ok(spreadShift(0, open) < 0);
  assert.equal(spreadShift(1, open), 0);
  assert.ok(spreadShift(2, open) > 0);
});

/** Runs the rail until it stops moving, as the page does. */
function settle(controller: ReturnType<typeof createRailController>, selected: number | null) {
  const input = { controller, count: 5, selected, size: { width: 1400, height: 700 }, delta: 1 / 60, reducedMotion: false };
  let frame = advanceRail(RESTING_RAIL, input);
  let frames = 1;
  while (!frame.state.isResting && frames < 600) {
    frame = advanceRail(frame.state, input);
    frames++;
  }
  return { ...frame, frames };
}

test("turns the pointed garment to face you, moves its neighbours and then stops drawing", () => {
  const controller = createRailController();
  const before = settle(controller, null);
  controller.hovered = 2;
  const { poses, frames } = settle(controller, null);
  assert.ok(frames < 600);
  assert.ok(Math.abs(poses[2].turn) < 0.01);
  assert.ok(poses[1].turn < -1.1);
  assert.ok(poses[1].position[0] < before.poses[1].position[0]);
  assert.ok(poses[3].position[0] > before.poses[3].position[0]);
});

test("brings the chosen garment forward and fades the others away", () => {
  const { poses } = settle(createRailController(), 1);
  assert.ok(poses[1].position[2] > 1.8);
  assert.ok(poses[1].opacity > 0.99);
  assert.ok(poses[0].opacity < 0.01);
});

test("draws an opened garment last and nearer things larger", () => {
  const controller = createRailController();
  controller.hovered = 1;
  assert.equal(paintOrder(settle(controller, null).poses).at(-1), 1);
  const lens = createLens(1400, 700);
  assert.deepEqual({ x: project(lens, [0, 0, 0]).x, y: project(lens, [0, 0, 0]).y }, { x: 700, y: 350 });
  assert.ok(project(lens, [1, 0, 1]).x > project(lens, [1, 0, 0]).x);
});

test("draws cloth without gaps between its pieces, dims it and skips what faces away", () => {
  const blank = () => ({ width: 8, height: 8, data: new Int32Array(64) });
  const cloth = { width: 4, height: 4, data: new Int32Array(16).fill(0xff8040c0 | 0) };
  const corner = (x: number, y: number) => ({ x, y, u: x / 2, v: y / 2, light: 0.5 });
  const [a, b, c, d] = [corner(0, 0), corner(8, 0), corner(0, 8), corner(8, 8)];

  const front = blank();
  drawTriangle(front, cloth, a, b, c);
  drawTriangle(front, cloth, b, d, c);
  assert.ok(front.data.every((pixel) => pixel === (0xff402060 | 0)));

  const away = blank();
  drawTriangle(away, cloth, a, c, b);
  assert.ok(away.data.every((pixel) => pixel === 0));
});

test("gives soft edges their full colour back for the canvas", () => {
  const target = new Int32Array(1);
  writePlain({ width: 1, height: 1, data: new Int32Array([0x80402010 | 0]) }, target);
  assert.equal((target[0] >>> 0).toString(16), "807f3f1f");
});
