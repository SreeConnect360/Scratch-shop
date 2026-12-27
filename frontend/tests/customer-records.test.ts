import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCustomerRecords, buildCustomerSheets, findCustomers, formatAddress, type CustomerSources } from "../src/lib/customer-records.ts";
import { describePaymentMessage } from "../src/lib/payment-messages.ts";

const order = (id: string, userId: string, date: string, total: number, status: string) =>
  ({ id, userId, customerName: "x", date, items: [{ productId: "p1", name: "Shirt", price: 500, qty: 1, selectedSize: "M" }], total, status, address: "Hyderabad" });

const sources: CustomerSources = {
  users: [
    { id: "u1", firstName: "Asha", lastName: "Rao", email: "asha@test.local", registeredAt: "2026-12-01", cart: [{ productId: "p1", name: "Shirt", price: 500, qty: 2 }] },
    { id: "u2", email: "ben@test.local", registeredAt: "2026-12-05", status: "Suspended", walletBalance: 90 },
  ],
  orders: [order("o1", "u1", "2026-12-02", 500, "Delivered"), order("o2", "u1", "2026-12-09", 800, "Cancelled")],
  returns: [{ id: "r1", orderId: "o1", customerId: "", productName: "Shirt", status: "Requested", refundAmount: 500, reason: "Too small" } as never],
  products: [{ id: "p1", name: "Shirt", price: 500 }],
  wallets: { u1: 450 },
  wishlists: { u1: ["p1", "gone"] },
  addresses: { u1: [{ full_name: "Asha", street_address: "12 Test Street", city: "Hyderabad", phone: "9000000001" }] },
};
const records = buildCustomerRecords(sources);
const find = (options: Partial<Parameters<typeof findCustomers>[1]>) =>
  findCustomers(records, { search: "", filter: "all", sort: "newest", ...options }).map(({ id }) => id);

test("joins everything a customer did under their account", () => {
  const [asha, ben] = records;
  assert.deepEqual(asha.orders.map(({ id }) => id), ["o2", "o1"]);
  assert.equal(asha.returns.length, 1, "a return without a customer id is matched through its order");
  assert.deepEqual(asha.wishlist.map(({ name }) => name), ["Shirt", "No longer sold"]);
  assert.deepEqual([asha.wallet, asha.phone, asha.isPhoneFromAddress], [450, "9000000001", true]);
  assert.deepEqual([ben.name, ben.wallet, ben.orders.length], ["ben@test.local", 90, 0]);
});

test("a cancelled order is not counted as money spent", () => {
  assert.equal(records[0].spent, 500);
});

test("search, filter and sort work together", () => {
  assert.deepEqual(find({}), ["u2", "u1"]);
  assert.deepEqual(find({ sort: "spent" }), ["u1", "u2"]);
  assert.deepEqual(find({ filter: "suspended" }), ["u2"]);
  assert.deepEqual(find({ filter: "never", search: "asha" }), []);
  assert.deepEqual(find({ search: "o1" }), ["u1"], "an order number finds its customer");
});

test("reads addresses saved as text, JSON text or fields", () => {
  assert.equal(formatAddress("  5 Lake Road, Kochi "), "5 Lake Road, Kochi");
  assert.equal(formatAddress('{"name":"Ben","city":"Kakinada"}'), "Ben, Kakinada");
  assert.equal(formatAddress(null), "");
});

test("the export has a sheet for each topic", () => {
  const sheets = Object.fromEntries(buildCustomerSheets(records).map(({ name, rows }) => [name, rows]));
  assert.deepEqual(Object.entries(sheets).map(([name, rows]) => [name, rows.length]), [["Customers", 2], ["Orders", 2], ["Returns", 1], ["Bag", 1], ["Wishlist", 2]]);
  assert.equal(sheets.Bag[0].Quantity, 2);
});

test("Razorpay messages read as plain words", () => {
  const read = (event_type: string) => describePaymentMessage({ event_type }).label;
  assert.equal(read("payment.captured"), "Payment received");
  assert.equal(read("payment.dispute.created"), "Dispute open");
  assert.equal(read("payment.dispute.won"), "Dispute won");
  assert.equal(read("invoice.partially_paid"), "Invoice partially paid");
});
