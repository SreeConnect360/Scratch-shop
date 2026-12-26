import assert from "node:assert/strict";
import { test } from "node:test";
import { formatOrderDate } from "@/lib/order-date";
import { getProductPricing } from "@/lib/product-pricing";
import { getProductRating } from "@/lib/product-rating";
import { arrangeProducts } from "@/lib/product-sort";
import { isSafeReturnPath } from "@/lib/return-path";
import { getCategoryTilePath, toShopPath } from "@/lib/shop-links";
import { getSizeStock, isSoldOut } from "@/lib/size-stock";

test("shows no crossed-out price when the original equals the selling price", () => {
  const pricing = getProductPricing({ price: "₹85,000", originalPrice: "₹85,000", discount: 0 });
  assert.equal(pricing.price, "₹85,000");
  assert.equal(pricing.originalPrice, null);
  assert.equal(pricing.percentOff, 0);
});

test("uses the recorded original price before the discount percentage", () => {
  const pricing = getProductPricing({ price: "₹1,999", originalPrice: "₹2,499", discount: 50 });
  assert.equal(pricing.price, "₹1,999");
  assert.equal(pricing.originalPrice, "₹2,499");
  assert.equal(pricing.percentOff, 20);
});

test("applies a discount percentage and groups rupees the Indian way", () => {
  const pricing = getProductPricing({ price: "125000", discount: 10 });
  assert.equal(pricing.price, "₹1,12,500");
  assert.equal(pricing.originalPrice, "₹1,25,000");
});

test("ignores an original price lower than the selling price", () => {
  const pricing = getProductPricing({ price: 500, originalPrice: 400 });
  assert.equal(pricing.originalPrice, null);
  assert.equal(pricing.priceValue, 500);
});

test("counts only approved reviews and gives no rating without any", () => {
  assert.equal(getProductRating({ customRating: 0 }, [{ rating: 5, status: "Pending" }]), null);
  assert.deepEqual(getProductRating({}, [{ rating: 4, status: "Approved" }, { rating: 1, status: "Rejected" }]), {
    score: 4,
    count: 1,
  });
});

test("weighs the admin's starting rating by its review count", () => {
  const rating = getProductRating({ customRating: 3, customReviewCount: 3 }, [{ rating: 5, status: "Approved" }]);
  assert.deepEqual(rating, { score: 3.5, count: 4 });
});

test("treats sizes without recorded stock as sold out, as checkout does", () => {
  const product = { sizes: ["S", "M"], stockPerSize: {} };
  assert.deepEqual(getSizeStock(product), [
    { size: "S", units: 0 },
    { size: "M", units: 0 },
  ]);
  assert.equal(isSoldOut(product), true);
  assert.equal(isSoldOut({ sizes: ["S", "M"], stockPerSize: { M: 2 } }), false);
});

test("sorts by price without changing the original list", () => {
  const products = [
    { id: "a", price: 300, stockPerSize: { S: 1 } },
    { id: "b", price: 100, stockPerSize: {} },
    { id: "c", price: 200, stockPerSize: { S: 1 } },
  ];
  const ids = (list: { id: string }[]) => list.map(({ id }) => id).join("");
  assert.equal(ids(arrangeProducts(products, "price-low", false)), "bca");
  assert.equal(ids(arrangeProducts(products, "price-high", true)), "ac");
  assert.equal(ids(products), "abc");
});

test("returns only to pages on this site, never back to sign-in", () => {
  assert.equal(isSafeReturnPath("/cart"), true);
  assert.equal(isSafeReturnPath("/orders?x=1"), true);
  for (const path of ["//evil.com", "/\\evil.com", "https://evil.com", "/login", "/register?a=1", null]) {
    assert.equal(isSafeReturnPath(path), false, String(path));
  }
});

test("turns admin addresses into shop paths and sends each tile to its own section", () => {
  assert.equal(toShopPath("https://reevibes.com/categories?bucketId=bkt1"), "/categories?bucketId=bkt1");
  assert.equal(toShopPath("https://example.com/a"), "https://example.com/a");
  assert.equal(getCategoryTilePath("Women", "/categories"), "/categories/women");
  assert.equal(getCategoryTilePath("New Arrivals", "/categories"), "/new-arrivals");
  assert.equal(getCategoryTilePath("Women", "/brands/onyx"), "/brands/onyx");
});

test("shows order dates as a day in India and leaves other text alone", () => {
  assert.equal(formatOrderDate("2026-12-26T20:21:58.166Z"), "27 Dec 2026");
  assert.equal(formatOrderDate("2026-12-26"), "26 Dec 2026");
  assert.equal(formatOrderDate("Yesterday"), "Yesterday");
  assert.equal(formatOrderDate(undefined), "Recent");
});
