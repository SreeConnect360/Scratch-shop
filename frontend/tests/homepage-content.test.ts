import assert from "node:assert/strict";
import { test } from "node:test";
import type { Product } from "@/lib/data";
import { countCategories, getLinkedCollection, isWithinSchedule, pickProducts, rankByDemand } from "@/lib/homepage-content";
import { getSectionTitle } from "@/lib/homepage-layout";

const make = (id: string, category = "Shirts"): Product => ({ id, category, name: id, house: "", price: "1", image: "", gender: "Men" });
const none = { productViews: {}, productCartAdditions: {}, productPurchases: {} };

test("keeps a banner up until the end of its last day", () => {
  const slide = { scheduleStart: "2026-09-13", scheduleEnd: "2026-09-14" };
  assert.equal(isWithinSchedule(slide, new Date("2026-09-14T22:00:00").getTime()), true);
  assert.equal(isWithinSchedule(slide, new Date("2026-09-15T00:01:00").getTime()), false);
  assert.equal(isWithinSchedule(slide, new Date("2026-09-12T00:00:00").getTime()), false);
  assert.equal(isWithinSchedule({ scheduleStart: "", scheduleEnd: "" }), true);
});

test("ends a banner at the exact time when one is given", () => {
  assert.equal(isWithinSchedule({ scheduleEnd: "2026-09-14T10:00" }, new Date("2026-09-14T11:00").getTime()), false);
  assert.equal(isWithinSchedule({ expiryDate: "2026-09-14", expiryTime: "10:00" }, new Date("2026-09-14T09:00").getTime()), true);
});

test("ranks wanted pieces first and avoids repeating another line", () => {
  const [a, b, c] = [make("a"), make("b"), make("c")];
  assert.deepEqual(rankByDemand([a, b, c], none, [a]).map((p) => p.id), ["b", "c", "a"]);
  assert.deepEqual(rankByDemand([a, b, c], { ...none, productPurchases: { a: 1 } }, [a]).map((p) => p.id), ["a", "b", "c"]);
});

test("shows picked products in the admin's order and drops missing ones", () => {
  assert.deepEqual(pickProducts([make("a"), make("b")], ["b", "gone", "a"]).map((p) => p.id), ["b", "a"]);
});

test("counts categories, biggest first", () => {
  assert.deepEqual(countCategories([make("a", "Tops"), make("b"), make("c"), make("d", " ")]), [{ name: "Shirts", count: 2 }, { name: "Tops", count: 1 }]);
});

test("finds the collection behind every kind of link, but never a hidden one", () => {
  const all = [{ id: "bkt1", name: "Summer Essentials" }, { id: "bkt2", name: "Secret", hidden: true }];
  assert.equal(getLinkedCollection("https://reevibes.com/categories?bucketId=bkt1", all)?.id, "bkt1");
  assert.equal(getLinkedCollection("/collections/summer-essentials", all)?.id, "bkt1");
  assert.equal(getLinkedCollection("/collections/secret", all), undefined);
  assert.equal(getLinkedCollection("/categories", all), undefined);
});

test("uses the admin's heading and falls back to a plain one", () => {
  assert.equal(getSectionTitle({ trending: { title: " Hot " } }, "trending"), "Hot");
  assert.equal(getSectionTitle({}, "trending"), "Trending now");
});
