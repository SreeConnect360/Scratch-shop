import assert from "node:assert/strict";
import { test } from "node:test";
import { correctWords, countChoices, countSlips, listColors, listSizes, matchesChoices, NO_CHOICES, readWish, searchProducts, withoutPart } from "@/lib/shop-search";

const make = (id: string, fields: object) => ({ id, name: id, house: "ReeVibes", gender: "Men", category: "Shirts", sizes: ["S", "M", "L"], price: "₹1,000", ...fields });
const shop = [
  make("hoodie", { name: "Black Hoodie", category: "Hoodie", color: "Black", price: "₹1,999", originalPrice: "₹2,499" }),
  make("shirt", { name: "White Formal Shirt", color: "White", material: "Cotton", description: "Good with jeans" }),
  make("jeans", { name: "Dark Straight Jeans", category: "Pants", type: "Jeans", color: "Dark blue", sizes: ["30", "32", "34"], price: "₹1,699" }),
  make("dress", { name: "Red Maxi Dress", category: "Dresses", gender: "Women", color: "Red", house: "Mansion House", price: "₹2,499" }),
];
const find = (query: string) => searchProducts(shop, query).exact.map(({ id }) => id);

test("finds pieces by name, colour, fabric, brand, kind, person, size and price", () => {
  assert.deepEqual(find("black hoodie"), ["hoodie"]);
  assert.deepEqual(find("mansion house"), ["dress"]);
  assert.deepEqual(find("cotton"), ["shirt"]);
  assert.deepEqual(find("show me jeans for men"), ["jeans"]);
  assert.deepEqual(find("women's dresses"), ["dress"]);
  assert.deepEqual(find("jeans 32"), ["jeans"]);
  assert.deepEqual(find("men under 1,700"), ["shirt", "jeans"]);
  assert.deepEqual(find("20% off"), ["hoodie"]);
  assert.deepEqual(find(""), ["hoodie", "shirt", "jeans", "dress"]);
});

test("small typing slips are put right and said so", () => {
  assert.equal(countSlips("shrit", "shirt", 2), 1);
  for (const [typed, id] of [["hodie", "hoodie"], ["whtie shrit", "shirt"], ["jaens", "jeans"], ["dres", "dress"]]) assert.ok(find(typed).includes(id), typed);
  assert.equal(searchProducts(shop, "blakc hoodie").corrected, "black hoodie");
  assert.equal(searchProducts(shop, "black hoodie").corrected, null);
  assert.equal(correctWords("hood", shop), "hood");
  assert.equal(correctWords("32", shop), "32");
});

test("what comes close is offered after what fits", () => {
  const { exact, near } = searchProducts(shop, "blue hoodie");
  assert.deepEqual(exact, []);
  assert.deepEqual(near.map(({ id }) => id), ["hoodie", "jeans"]);
  assert.deepEqual(searchProducts(shop, "zzzzz"), { exact: [], near: [], corrected: null });
});

test("a part can be taken out of the words", () => {
  const wish = readWish("men's black shirt size m under 1500");
  assert.deepEqual([wish.gender, wish.color, wish.categories, wish.size, wish.maxPrice], ["Men", "black", ["Shirts"], "M", 1500]);
  assert.equal(readWish(withoutPart(wish, "color")).color, null);
  assert.equal(readWish(withoutPart(wish, "price")).maxPrice, null);
  assert.equal(readWish(withoutPart(wish, "color")).maxPrice, 1500);
});

test("the filter panel splits sizes and limits price from both sides", () => {
  assert.deepEqual(listSizes(shop), { tops: ["S", "M", "L"], bottoms: ["30", "32", "34"] });
  assert.deepEqual(listColors(shop), ["black", "white", "red", "blue"]);
  const inRange = (choices: object) => shop.filter((product) => matchesChoices(product, { ...NO_CHOICES, ...choices })).map(({ id }) => id);
  assert.deepEqual(inRange({ minPrice: 1500, maxPrice: 2000 }), ["hoodie", "jeans"]);
  assert.deepEqual(inRange({ sizes: ["32"], colors: ["blue", "red"] }), ["jeans"]);
  assert.equal(countChoices({ ...NO_CHOICES, sizes: ["M"], minPrice: 5 }), 2);
});
