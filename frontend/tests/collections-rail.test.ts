import assert from "node:assert/strict";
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
