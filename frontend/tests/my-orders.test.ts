import assert from "node:assert/strict";
import { test } from "node:test";
import { canCancel, headlineOf, readOrder, readReturn, refundFor, returnableUnits, returnDaysLeft, sizesOf, unitsOf } from "@/lib/my-orders";
import { photoList } from "@/lib/photo-address";
import { addressLines, addressProblem, readAddress, writeAddress } from "@/lib/saved-address";

const NOW = Date.parse("2026-12-27T10:00:00Z");
const items = [{ productId: "p1", name: "Shirt", price: "₹1,000", image: "", selectedSize: "M", qty: 2 }];
const order = (extra = {}) => readOrder({ id: "O1", status: "Delivered", itemsJson: JSON.stringify(items), total: 1800, deliveredAt: "2026-12-25T10:00:00Z", deliverTo: {}, ...extra });
const sentBack = (extra = {}) => readReturn({ id: "R1", orderId: "O1", productId: "p1", status: "Return Requested", qty: 1, ...extra });

test("reads the pieces of an order and leaves an unreadable list empty", () => {
  assert.equal(unitsOf(order().lines[0]), 2);
  assert.match(sizesOf(order().lines[0]), /M/);
  assert.deepEqual(readOrder({ id: "O2", status: "Placed", itemsJson: "{broken" }).lines, []);
});

test("offers a return for seven days after delivery and for pieces not sent back yet", () => {
  assert.ok(returnDaysLeft(order(), NOW) > 0);
  assert.equal(returnDaysLeft(order({ deliveredAt: "2026-12-01T10:00:00Z" }), NOW), 0);
  assert.equal(returnDaysLeft(order({ status: "Shipped", deliveredAt: null }), NOW), 0);
  assert.equal(returnableUnits(order().lines[0], order(), []), 2);
  assert.equal(returnableUnits(order().lines[0], order(), [sentBack()]), 1);
  assert.equal(returnableUnits(order().lines[0], order(), [sentBack({ status: "Rejected" })]), 2);
});

test("refunds what was paid after the discount, not the listed price", () => {
  assert.equal(refundFor(order(), order().lines[0], 1), 900);
});

test("lets a customer cancel only before the parcel leaves", () => {
  assert.equal(canCancel(order({ status: "Processing" })), true);
  assert.equal(canCancel(order({ status: "Shipped" })), false);
});

test("says when the parcel arrives", () => {
  const text = headlineOf(order({ status: "Shipped", deliveredAt: null, expectedDate: "2026-12-30" }), "2026-12-27");
  assert.match(text, /30/);
});

test("gives saved photo paths the server's address and leaves full addresses alone", () => {
  const [ours, older] = photoList("/api/photos/abc, https://example.com/a.jpg");
  assert.match(ours, /^https?:\/\/.+\/api\/photos\/abc$/);
  assert.equal(older, "https://example.com/a.jpg");
});

test("saves an address and reads it back, whatever its format", () => {
  const draft = { name: "Asha", phone: "9876543210", street: "12 Lake Road", city: "Kakinada", district: "Kakinada", state: "Andhra Pradesh", pincode: "533001" };
  assert.deepEqual(readAddress(writeAddress(draft), { name: "", phone: "" }), draft);
  assert.deepEqual(addressLines(draft), ["12 Lake Road", "Kakinada", "Andhra Pradesh 533001"]);
  assert.equal(readAddress("12 Lake Road, Kakinada, Andhra Pradesh - 533001", { name: "Asha", phone: "1" }).pincode, "533001");
  assert.equal(readAddress({ raw: writeAddress(draft) }, { name: "", phone: "" }).city, "Kakinada");
});

test("asks for whatever the courier needs", () => {
  const draft = { name: "Asha", phone: "9876543210", street: "12 Lake Road", city: "Kakinada", district: "", state: "Andhra Pradesh", pincode: "533001" };
  assert.equal(addressProblem(draft), null);
  assert.match(addressProblem({ ...draft, pincode: "0123" }) ?? "", /pincode/);
  assert.match(addressProblem({ ...draft, phone: "12" }) ?? "", /phone/);
});
