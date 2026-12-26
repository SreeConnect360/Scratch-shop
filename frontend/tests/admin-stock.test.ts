import assert from "node:assert/strict";
import { test } from "node:test";
import { getAttentionItems } from "@/lib/admin-attention";
import type { AdminOrder } from "@/lib/fulfillment";
import type { ReturnRequest } from "@/lib/portal-state";
import { editDraft, getStockLevel, getStockRow, parseUnits, readDraft, sortSizes } from "@/lib/stock-table";
import { saveSizeStock } from "@/lib/supabase-size-stock";

const shirt = { id: "p1", name: "Shirt", sizes: ["M", "S"], stockPerSize: { S: 10, M: 2, XL: 7 } };
const order = (status: string, extra: Partial<AdminOrder> = {}) => ({ id: status, status, items: [], total: 1, ...extra }) as unknown as AdminOrder;
const request = (status: string) => ({ id: status, status }) as unknown as ReturnRequest;

test("sorts letter sizes by size and numbers by value, without repeats", () => {
  assert.deepEqual(sortSizes(["32", "XL", "S", "28", "M", "S", "Free"]), ["S", "M", "XL", "28", "32", "Free"]);
});

test("includes a stocked size that the size list forgot", () => {
  assert.deepEqual(getStockRow(shirt), [{ size: "S", units: 10 }, { size: "M", units: 2 }, { size: "XL", units: 7 }]);
});

test("tells sold out, low and healthy stock apart", () => {
  assert.equal(getStockLevel({ ...shirt, stockPerSize: {} }, 5), "out");
  assert.equal(getStockLevel(shirt, 5), "low");
  assert.equal(getStockLevel(shirt, 1), "ok");
});

test("accepts only whole units from zero up", () => {
  assert.equal(parseUnits(" 12 "), 12);
  for (const text of ["", "-1", "1.5", "ten", "1e3", "100000"]) assert.equal(parseUnits(text), null, text);
});

test("forgets a draft once the saved number is typed back", () => {
  const drafts = editDraft({}, shirt, "M", "9");
  assert.deepEqual(drafts, { p1: { M: "9" } });
  assert.deepEqual(editDraft(drafts, shirt, "M", "2"), {});
  assert.equal(readDraft({ M: "9", S: "" }), null);
});

test("lists only work that is waiting, and ignores hidden products", () => {
  const items = getAttentionItems({
    products: [{ ...shirt, stockPerSize: {} }, { ...shirt, id: "p2", status: "DRAFT", stockPerSize: {} }],
    orders: [order("Processing"), order("Delivered"), order("Cancelled", { razorpayPaymentId: "pay", razorpayAmountPaid: 5 })],
    returns: [request("Item Received"), request("Rejected")],
    lowStockLimit: 5,
  });
  assert.deepEqual(items.map(({ id, count }) => [id, count]), [["confirm", 1], ["cancelled", 1], ["refund", 1], ["out", 1]]);
  assert.equal(items[0].label, "order to confirm");
});

/** A one-row stand-in for the catalogue that answers the way the database's REST API does. */
function fakeCatalogue(row: { sizes_json: string; stock_per_size_json: string }, beforeWrite: (() => void) | null, canWrite = true) {
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    if (init.method !== "PATCH") return Response.json([{ ...row }]);
    beforeWrite?.();
    beforeWrite = null;
    const expected = new URL(url).searchParams.get("stock_per_size_json");
    if (!canWrite || expected !== `eq.${row.stock_per_size_json}`) return Response.json([]);
    Object.assign(row, JSON.parse(String(init.body)));
    return Response.json([{ id: "p1" }]);
  }) as typeof fetch;
  return row;
}

test("keeps an order's stock change that lands while the owner is saving", async () => {
  const row = fakeCatalogue({ sizes_json: '["S","M"]', stock_per_size_json: '{"S":10,"M":4}' }, () => {
    row.stock_per_size_json = '{"S":9,"M":4}';
  });
  const saved = await saveSizeStock("p1", { M: 20 }, ["S", "M"]);
  assert.deepEqual(saved.stockPerSize, { S: 9, M: 20 });
  assert.equal(saved.stockQuantity, 29);
});

test("records the sizes shoppers see when a product never had any", async () => {
  const row = fakeCatalogue({ sizes_json: "[]", stock_per_size_json: "{}" }, null);
  await saveSizeStock("p1", { M: 3 }, ["S", "M", "L"]);
  assert.equal(row.sizes_json, '["S","M","L"]');
  assert.equal(row.stock_per_size_json, '{"S":0,"M":3,"L":0}');
});

test("reports a save the database refused instead of pretending it worked", async () => {
  fakeCatalogue({ sizes_json: '["S"]', stock_per_size_json: '{"S":1}' }, null, false);
  await assert.rejects(saveSizeStock("p1", { S: 5 }, ["S"]), /not saved/);
});
