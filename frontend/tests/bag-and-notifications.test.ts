import assert from "node:assert/strict";
import { test } from "node:test";
import { centredIndex, centringLimit, centringOffset, garmentUnder } from "@/components/shop/collections/rail-math";
import { createRailController } from "@/components/shop/collections/rail-controller";
import { RESTING_RAIL, advanceRail } from "@/components/shop/collections/rail-motion";
import { checkBag, findCheckoutProblem, readBag, withoutDeleted } from "@/lib/bag";
import { draftForCoupon, draftForProduct, findDraftProblem, blankDraft } from "@/lib/notification-draft";
import { buildFeed, formatAge, type ShopNotification } from "@/lib/notification-feed";
import { isForGender, isInGroup, listGroups } from "@/lib/product-groups";

const product = (id: string, extra = {}) => ({ id, name: id, price: "₹1,000", sizes: ["S", "M"], stockPerSize: { S: 2, M: 0 }, ...extra });
const item = (productId: string, extra = {}) => ({ productId, name: productId, price: "₹1,200", qty: 1, selectedSize: "S", ...extra });

test("shows sold-out and hidden pieces as unavailable, drops deleted ones and uses today's price", () => {
  const products = [product("ok"), product("hidden", { visibility: "HIDDEN" }), product("sold", { stockPerSize: { S: 0, M: 0 } })];
  const bag = checkBag([item("ok"), item("ok", { selectedSize: "M" }), item("hidden"), item("sold"), item("deleted")], products);
  assert.deepEqual(bag.map(({ productId }) => productId), ["ok", "ok", "hidden", "sold"]);
  assert.equal(bag[0].unavailable, null);
  assert.equal(bag[0].price, "₹1,000");
  assert.match(bag[1].unavailable ?? "", /Size M/);
  assert.match(bag[2].unavailable ?? "", /not on sale/);
  assert.match(bag[3].unavailable ?? "", /out of stock/);
});

test("keeps a coupon price, and judges nothing before the catalogue is loaded", () => {
  assert.equal(checkBag([item("ok", { price: "₹900", appliedCoupon: "TEN" })], [product("ok")])[0].price, "₹900");
  assert.equal(checkBag([item("deleted")], [])[0].unavailable, null);
  assert.deepEqual(withoutDeleted(["a", "b"], (id) => id, []), ["a", "b"]);
  assert.deepEqual(withoutDeleted(["a", "b"], (id) => id, [{ id: "b" }]), ["b"]);
});

test("takes a product page coupon off today's price, and drops one that no longer works", () => {
  const coupon = { code: "TEN", discount: 10, type: "percentage" as const, expiryDate: "unlimited", usageLimit: 100, userEligibility: "All", active: true };
  const priceWith = (extra: object, price = "₹900") =>
    checkBag([item("ok", { price, appliedCoupon: "ten" })], [product("ok", { price: "₹2,000" })], [{ ...coupon, ...extra }])[0].price;
  assert.equal(priceWith({}), "₹1,800");
  assert.equal(priceWith({ type: "fixed", discount: 150 }), "₹1,850");
  assert.equal(priceWith({ type: "fixed", discount: 5000 }), "₹0");
  for (const gone of [{ active: false }, { expiryDate: "2020-01-01" }, { usedCount: 100 }, { code: "OTHER" }, { brand: "Elsewhere" }, { type: "wallet" }]) {
    assert.equal(priceWith(gone), "₹2,000");
  }
});

test("reads bags of the website, of the phone app and of its older versions", () => {
  const own = item("a", { sizeBreakdown: { S: 1, M: 2 } });
  const older = { id: "c1", product: { id: "b", name: "Dress", house: "Gucci", price: 1299, images: ["b.jpg"] }, quantity: 2, selected_size: "L", selected_color: "Black" };
  assert.deepEqual(readBag([own, older, null, {}]), [
    own,
    { productId: "b", name: "Dress", house: "Gucci", price: "₹1,299", image: "b.jpg", qty: 2, selectedSize: "L" },
  ]);
  assert.deepEqual(readBag("nonsense"), []);
});

test("stops a payment when a piece is gone, dearer or short", () => {
  const products = [product("ok")];
  assert.equal(findCheckoutProblem([item("ok", { price: "₹1,000" })], products), null);
  assert.match(findCheckoutProblem([item("ok")], products) ?? "", /price/);
  assert.match(findCheckoutProblem([item("ok", { price: "₹1,000", qty: 3 })], products) ?? "", /Only 2/);
  assert.match(findCheckoutProblem([item("deleted")], products) ?? "", /no longer sold/);
});

test("merges categories that mean the same and lists only those with pieces", () => {
  const products = [{ category: "Pants", gender: "Men" }, { category: "Bottoms", gender: "Women" }, { category: "Hoodie", gender: "Unisex" }, { category: "T-Shirts", categoriesList: ["T-Shirts"], gender: "Men" }, { category: "Shirts" }];
  assert.deepEqual(listGroups(products), [{ name: "Bottoms", count: 2 }, { name: "Hoodies", count: 1 }, { name: "Shirts", count: 1 }, { name: "T-Shirts", count: 1 }]);
  assert.equal(isInGroup(products[3], "Shirts"), false);
  assert.equal(isInGroup(products[0], "Cargos"), true);
  assert.equal(isForGender(products[2], "Women"), true);
  assert.equal(isForGender(products[0], "Women"), false);
});

const row = (id: string, extra: Partial<ShopNotification> = {}): ShopNotification => ({
  id, kind: "info", title: id, body: "", link: "/", image: null, item_id: null, user_id: null, source: "auto", created_at: "2026-12-27T10:00:00Z", ...extra,
});

test("builds one list of messages without doubles, newest first", () => {
  const now = Date.parse("2026-12-27T12:00:00Z");
  const order = { id: "n-1", icon: "order", title: "Shipped", body: "", time: "2026-12-27T11:00:00Z", unread: true };
  const rows = [row("sale", { kind: "sale", item_id: "p" }), row("mine", { kind: "price_drop", item_id: "p", user_id: "u" }), row("old", { created_at: "2026-10-01T00:00:00Z" }), row("gone")];
  const feed = buildFeed(rows, [order, order], { readAt: Date.parse("2026-12-27T10:30:00Z"), dismissed: ["gone"] }, now);
  assert.deepEqual(feed.map(({ id, isUnread }) => [id, isUnread]), [["n-1", true], ["mine", false]]);
  assert.equal(formatAge(now - 3 * 60 * 60 * 1000, now), "3 h ago");
});

test("fills in and checks what the admin sends", () => {
  const filled = { ...blankDraft("product"), ...draftForProduct({ id: "p", name: "Linen shirt", price: "₹800", originalPrice: "₹1,000", slug: "linen-shirt" }) };
  assert.equal(filled.link, "/product/linen-shirt");
  assert.equal(filled.body, "Now ₹800 instead of ₹1,000 (20% off).");
  assert.equal(findDraftProblem(filled), null);
  assert.ok(findDraftProblem(blankDraft("product")));
  assert.ok(findDraftProblem({ ...filled, link: "//evil.example" }));
  assert.ok(findDraftProblem({ ...filled, image: "javascript:alert(1)" }));
  assert.match(draftForCoupon({ code: "TEN", discount: 10, type: "percentage", expiryDate: "unlimited" }).title ?? "", /10% off/);
});

test("on phones every garment can reach the middle, and a tap beside the clothes hits nothing", () => {
  const [count, gap] = [6, 0.7];
  for (let index = 0; index < count; index++) {
    const offset = centringOffset(index, count, gap);
    assert.equal(centredIndex(offset, count, gap), index);
    assert.ok(Math.abs(offset) <= centringLimit(count, gap) + 1e-9);
  }
  const tap = { offset: centringOffset(2, count, gap), count, gap, facing: 2 };
  assert.equal(garmentUnder({ ...tap, x: 0.1, y: 0 }), 2);
  assert.equal(garmentUnder({ ...tap, x: 1.2, y: 0 }), 3);
  assert.equal(garmentUnder({ ...tap, x: 0, y: -1.5 }), null);
  assert.equal(garmentUnder({ ...tap, offset: centringOffset(5, count, gap), facing: 5, x: 1.4, y: 0 }), null);
});

test("a swipe made before the rail is drawn still ends on a garment", () => {
  const controller = createRailController();
  controller.targetOffset = centringOffset(5, 6, controller.gap);
  advanceRail(RESTING_RAIL, { controller, count: 6, selected: null, size: { width: 375, height: 420 }, delta: 1 / 60, reducedMotion: false });
  assert.ok(Math.abs(controller.targetOffset - centringOffset(5, 6, controller.gap)) < 1e-9);
});
