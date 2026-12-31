import assert from "node:assert/strict";
import { test } from "node:test";
import type { Product } from "@/lib/data";
import { createBlankDraft, finalizeDraft, toDraft } from "@/lib/product-draft";
import { readProductRows } from "@/lib/product-import";
import { suggestFor } from "@/lib/related-products";
import { productHead } from "@/lib/seo";

const piece = (id: string, house: string, category: string, gender: string, units = 3): Product =>
  ({ id, name: id, slug: id, house, price: "₹1,000", category, gender, image: `https://img.example/${id}.jpg`, sizes: ["M"], stockPerSize: { M: units } }) as never;

test("the first row is the brand, two more follow, and no piece comes twice", () => {
  const shop = [...Array(9)].map((_, index) => piece(`a${index}`, "Zara", "Shirts", "Men")).concat([...Array(12)].map((_, index) => piece(`b${index}`, "Dior", index % 2 ? "Dresses" : "Shirts", index % 3 ? "Women" : "Men")));
  const rows = suggestFor(shop[0], shop);
  assert.deepEqual(rows.map(({ title }) => title).slice(0, 2), ["More from Zara", "You may also like"]);
  assert.equal(rows.length, 3);
  assert.ok(rows[0].products.every(({ house }) => house === "Zara"));
  const ids = rows.flatMap(({ products }) => products.map(({ id }) => id));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(!ids.includes("a0"));
});

test("a brand with one piece still gets three rows, and sold-out pieces come last", () => {
  const shop = [piece("only", "Atelier", "Shirts", "Unisex"), piece("gone", "Zara", "Shirts", "Men", 0), ...[...Array(14)].map((_, index) => piece(`c${index}`, "Zara", "Tops", "Women"))];
  const rows = suggestFor(shop[0], shop);
  assert.deepEqual(rows.map(({ title }) => title), ["You may also like", "More to explore", "Popular pieces"]);
  assert.equal(suggestFor(undefined, shop)[0].title, "You may like these instead");
  assert.deepEqual(suggestFor(shop[0], [shop[0]]), []);
});

test("cards show the discount unless the owner takes the tick away", () => {
  assert.equal(createBlankDraft().showCardDiscount, true);
  assert.equal(toDraft(piece("x", "Zara", "Tops", "Women")).showCardDiscount, true);
  const headers = ["Product Name", "Price", "Sizes", "Images URLs", "Discount on Card"];
  const [shown, hidden] = readProductRows([headers, ["Tee", "500", "S", "https://a.b/c.jpg", ""], ["Top", "500", "S", "https://a.b/c.jpg", "No"]], []);
  assert.deepEqual([shown.showCardDiscount, hidden.showCardDiscount], [true, false]);
  assert.equal(finalizeDraft(hidden, true).showCardDiscount, false);
});

test("a shared link shows the picture with the store's name", () => {
  const { meta } = productHead(piece("red dress", "Zara", "Dresses", "Women"));
  assert.equal(meta.find((entry) => entry.property === "og:image")?.content, "https://api.reevibes.com/api/products/red%20dress/share.jpg");
});
