import assert from "node:assert/strict";
import { test } from "node:test";
import type { Product } from "@/lib/data";
import {
  addPhotoLinks, createBlankDraft, dropUneditedStock, finalizeDraft, getDraftProblems, isPublished, matchCategory, matchesSearch, moveItem, toDraft,
} from "@/lib/product-draft";
import { readProductRows } from "@/lib/product-import";

const shirt: Product = {
  id: "p1", slug: "linen-shirt", name: "Linen Shirt", house: "ReeVibes", price: "₹1,20,000", originalPrice: "₹1,50,000", image: "https://a/1.jpg",
  images: ["https://a/1.jpg"], gender: "Men", category: "Shirts", sizes: ["M", "S"], stockPerSize: { M: 2, S: 0 }, customRating: 4.8, status: "UNPUBLISHED",
};

test("a saved product goes through the form unchanged", () => {
  const saved = finalizeDraft(toDraft(shirt), false);
  assert.equal(saved.price, "₹1,20,000");
  assert.equal(saved.originalPrice, "₹1,50,000");
  assert.equal(saved.discount, 20);
  assert.equal(saved.slug, "linen-shirt");
  assert.equal(saved.customRating, 4.8);
  assert.deepEqual(saved.stockPerSize, { S: 0, M: 2 });
  assert.equal(isPublished(saved), false);
});

test("nothing is invented for details the owner left empty", () => {
  const saved = finalizeDraft(toDraft(shirt), true);
  assert.equal(saved.productInfo, "");
  assert.equal(saved.material, "");
});

test("a new product cannot be saved until the essentials are there", () => {
  assert.deepEqual(Object.keys(getDraftProblems(createBlankDraft())).sort(), ["category", "name", "photos", "price"]);
  assert.deepEqual(getDraftProblems(toDraft(shirt)), {});
});

test("an old price below the selling price, repeated sizes and broken units are refused", () => {
  assert.ok(getDraftProblems({ ...toDraft(shirt), oldPrice: "10" }).oldPrice);
  assert.ok(getDraftProblems({ ...toDraft(shirt), sizes: [{ size: "s", units: "1" }, { size: "S", units: "1" }] }).sizes);
  assert.ok(getDraftProblems({ ...toDraft(shirt), sizes: [{ size: "S", units: "1.5" }] }).sizes);
});

test("a category typed another way joins the one the shop has", () => {
  assert.equal(matchCategory(" hoodie ", ["Hoodies", "Shirts"]), "Hoodies");
  assert.equal(matchCategory("tshirts", ["T-Shirts"]), "T-Shirts");
  assert.equal(matchCategory("Caps", ["Shirts"]), "Caps");
});

test("photo links can be pasted together, and photos and buckets moved", () => {
  assert.deepEqual(addPhotoLinks(["https://a/1.jpg"], "https://a/1.jpg, https://a/2.jpg\nnot-a-link"), ["https://a/1.jpg", "https://a/2.jpg"]);
  assert.deepEqual(moveItem(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
  assert.deepEqual(moveItem(["a", "b"], 0, -1), ["a", "b"]);
});

test("searching men does not list women's products", () => {
  assert.equal(matchesSearch({ ...shirt, gender: "Women" }, "men shirt"), false);
  assert.equal(matchesSearch(shirt, "men linen"), true);
});

test("an imported row keeps gaps empty so they are asked for", () => {
  const [draft] = readProductRows([["Product Name", "Category", "Sizes", "Quantities", "Price", "Discounted Price"], ["Tee", "tshirt", "S,M", "3", "900", "700"]], ["T-Shirts"]);
  assert.equal(draft.category, "T-Shirts");
  assert.equal(draft.price, "700");
  assert.equal(draft.oldPrice, "900");
  assert.deepEqual(draft.sizes, [{ size: "S", units: "3" }, { size: "M", units: "" }]);
  assert.ok(getDraftProblems(draft).photos);
});

test("stock is only sent when it was edited", () => {
  const draft = toDraft(shirt);
  assert.equal(dropUneditedStock(draft, finalizeDraft(draft, true)).stockPerSize, undefined);
  const edited = { ...draft, sizes: [{ size: "S", units: "4" }] };
  assert.deepEqual(dropUneditedStock(edited, finalizeDraft(edited, true)).stockPerSize, { S: 4 });
});
