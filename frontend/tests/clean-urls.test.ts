import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cleanUrlRewrite,
  searchPagePath,
  toInternalAddress,
  toPublicAddress,
} from "../src/lib/clean-urls";
import { findCollection, getCollectionSlug } from "../src/lib/slug";

const cases: [string, Record<string, unknown>, string][] = [
  ["/categories", {}, "/categories"],
  ["/categories", { view: "collections" }, "/collections"],
  ["/categories", { bucketId: "summer-essentials" }, "/collections/summer-essentials"],
  ["/categories", { tag: "New" }, "/new-arrivals"],
  ["/categories", { tag: "Trending", gender: "Women" }, "/trending/women"],
  ["/categories", { gender: "Men", category: "t-shirts" }, "/categories/men/t-shirts"],
  ["/categories", { brand: "atelier-royale" }, "/brands/atelier-royale"],
  ["/categories", { q: "red shirt" }, "/categories/search/red-shirt"],
  [
    "/categories",
    { gender: "Women", q: "black t-shirt " },
    "/categories/women/search/black-t_shirt-",
  ],
  ["/account", { tab: "addresses" }, "/account/addresses"],
  ["/orders", { tab: "returns" }, "/orders/returns"],
  ["/admin", { tab: "products" }, "/admin/products"],
  ["/search", { q: "linen" }, "/search/linen"],
  ["/cart", { buyNow: "true" }, "/checkout"],
  ["/cart", { buyNow: "true", productId: "black-hoodie", size: "XL" }, "/checkout/black-hoodie/XL"],
  [
    "/cart",
    { buyNow: "true", productId: "p", size: "Multi-Size (S: 2, M: 1)", coupon: "NEW10" },
    "/checkout/p/multi-Sx2-Mx1/NEW10",
  ],
];

test("every page address is symbol-free and leads back to the same page", () => {
  for (const [pathname, search, expected] of cases) {
    const shown = toPublicAddress(pathname, search);
    assert.deepEqual(shown, { pathname: expected, search: {} }, expected);
    assert.deepEqual(toInternalAddress(shown.pathname, {}), { pathname, search }, expected);
  }
});

test("the section a page opens on needs no path of its own", () => {
  assert.equal(toPublicAddress("/account", { tab: "profile" }).pathname, "/account");
  assert.equal(toPublicAddress("/orders", { tab: "history" }).pathname, "/orders");
  const shown = cleanUrlRewrite.output({
    url: new URL("https://reevibes.com/account?tab=profile"),
  });
  assert.equal(shown.href, "https://reevibes.com/account");
});

test("names become readable slugs", () => {
  assert.equal(
    toPublicAddress("/categories", { brand: "Atelier Royale" }).pathname,
    "/brands/atelier-royale",
  );
  assert.equal(
    toPublicAddress("/categories", { category: "Ethnic Wear" }).pathname,
    "/categories/ethnic-wear",
  );
});

test("leaves other pages alone and keeps what it cannot place", () => {
  assert.equal(toInternalAddress("/product/black-hoodie", {}).pathname, "/product/black-hoodie");
  assert.equal(toInternalAddress("/collections/a/b/c/d", {}).pathname, "/collections/a/b/c/d");
  assert.deepEqual(toPublicAddress("/cart", {}), { pathname: "/cart", search: {} });
  assert.deepEqual(toPublicAddress("/categories", { category: "Men" }), {
    pathname: "/categories",
    search: { category: "Men" },
  });
  assert.deepEqual(toPublicAddress("/categories", { q: ".." }), {
    pathname: "/categories",
    search: { q: ".." },
  });
});

test("search text with symbols and number-like text survives the address bar", () => {
  for (const q of ["men's 50% off", "a/b", "2024", "caf\u00e9"]) {
    const url = new URL(searchPagePath(q), "https://reevibes.com");
    const inside = cleanUrlRewrite.input({ url });
    assert.equal(cleanUrlRewrite.output({ url: inside }).href, url.href);
    assert.equal(toInternalAddress(url.pathname, {}).search.q, q);
  }
});

test("collections are found by name or id, and shared names fall back to the id", () => {
  const all = [
    { id: "b1", name: "Summer Essentials" },
    { id: "b2", name: "Noir" },
    { id: "b3", name: "Noir" },
  ];
  assert.equal(findCollection(all, "summer-essentials")?.id, "b1");
  assert.equal(findCollection(all, "b1")?.id, "b1");
  assert.equal(getCollectionSlug(all[1], all), "b2");
});
