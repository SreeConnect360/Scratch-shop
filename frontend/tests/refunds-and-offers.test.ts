import assert from "node:assert/strict";
import { test } from "node:test";
import { describeRefund, getOrderStage, getRefundDue } from "@/components/admin/fulfillment/fulfillment-view";
import { getTrackingPage, OTHER_COURIER } from "@/lib/couriers";
import { getOrderTimeline, getRefundTimeline } from "@/lib/customer-timeline";
import type { AdminOrder } from "@/lib/fulfillment";
import { placeOf, readOrder } from "@/lib/my-orders";
import { onlyLetters } from "@/lib/names";
import { getProductPricing } from "@/lib/product-pricing";
import { placesLeft, readOffer, withOffer, withoutOffer } from "@/lib/quick-offer";
import { mapSupabaseRowToProduct } from "@/lib/supabase-catalog";
import { readTopUp } from "@/lib/wallet-topup";

const row = { id: "p1", name: "Shirt", price: "1000", original_price: "1500", offer_id: "o1", offer_price: "700.00", offer_limit: 3, offer_used: 1 };

test("a running offer is the price of the day, and the usual price is kept for the admin", () => {
  const product = mapSupabaseRowToProduct(row);
  assert.deepEqual([product.price, product.originalPrice, product.discount], ["₹700", "₹1,500", 53]);
  assert.equal(getProductPricing(product).priceValue, 700);
  assert.equal(placesLeft(product.offer!), 2);
  const stored = withoutOffer(product);
  assert.deepEqual([stored.price, stored.originalPrice, stored.offer, stored.usual], ["₹1,000", "₹1,500", undefined, undefined]);
});

test("without a discount the usual price is the one struck through", () => {
  const product = mapSupabaseRowToProduct({ ...row, original_price: "1000" });
  assert.deepEqual([product.price, product.originalPrice, product.discount], ["₹700", "₹1,000", 30]);
  const percent = mapSupabaseRowToProduct({ ...row, original_price: null, discount: 20 });
  assert.deepEqual([percent.price, percent.originalPrice], ["₹700", "₹1,000"]);
});

test("a full, dearer or broken offer changes nothing", () => {
  assert.equal(mapSupabaseRowToProduct({ ...row, offer_used: 3 }).price, "₹1,000");
  assert.equal(mapSupabaseRowToProduct({ ...row, offer_price: "1000" }).price, "₹1,000");
  assert.equal(readOffer({ offer_id: null, offer_price: 5, offer_limit: 5 }), undefined);
  assert.equal(withOffer({ price: "₹900" }, undefined).price, "₹900");
});

const order = (fields: Partial<AdminOrder>): AdminOrder => ({ id: "O", userId: "U", customerName: "A", date: "", items: [], total: 500, status: "Cancelled", address: "", ...fields });

test("the admin is asked for a refund only when one did not go by itself", () => {
  assert.equal(getRefundDue(order({ paymentMethod: "ReeVibes Wallet", walletAmountUsed: 500, paymentStatus: "Paid" })), 500);
  assert.equal(getRefundDue(order({ razorpayPaymentId: "pay", razorpayAmountPaid: 500, paymentStatus: "Refund Processing", refundStatus: "Processing" })), 0);
  assert.equal(getRefundDue(order({ razorpayPaymentId: "pay", razorpayAmountPaid: 500, refundStatus: "Failed" })), 500);
  assert.equal(getRefundDue(order({ walletAmountUsed: 500, paymentStatus: "Refunded" })), 0);
  assert.equal(getRefundDue(order({ paymentMethod: "Cash on Delivery (COD)", paymentStatus: "Pending" })), 0);
  assert.equal(getRefundDue(order({ status: "Delivered", walletAmountUsed: 500 })), 0);
  assert.match(describeRefund(order({ refundStatus: "Completed", refundAmount: 500, refundTo: "UPI (a@b)", refundReference: "rfnd_1" }))!.text, /₹500 refunded to UPI \(a@b\)\. Reference rfnd_1/);
  assert.equal(describeRefund(order({})), null);
});

test("an order with the owner's courier leaves the list to confirm", () => {
  assert.equal(getOrderStage(order({ status: "Ready to Ship", ownCourier: true })), "book");
  assert.equal(getOrderStage(order({ status: "Ready to Ship" })), "confirm");
});

test("each courier's page gets the number in the right place", () => {
  assert.equal(getTrackingPage("Delhivery", " DL 1 "), "https://www.delhivery.com/track-v2/package/DL%201");
  assert.equal(getTrackingPage("Xpressbees", ""), "");
  assert.equal(getTrackingPage("India Post", "EE1"), "https://www.indiapost.gov.in/");
  assert.equal(getTrackingPage(OTHER_COURIER, "1"), "");
});

test("the refund steps and the parcel's last place are shown to the customer", () => {
  assert.equal(getRefundTimeline("Processing").current, 1);
  assert.equal(getRefundTimeline("Completed").current, 2);
  assert.equal(getOrderTimeline("Cancelled").notice, "This order was cancelled.");
  const events = [{ at: null, title: "Shipped", place: null }, { at: null, title: "Reached", place: "Vizag" }];
  assert.equal(placeOf(readOrder({ status: "Shipped", itemsJson: "[]", events })), "Vizag");
  assert.equal(placeOf(readOrder({ status: "Delivered", itemsJson: "[]", events })), null);
  assert.equal(readOrder({ itemsJson: "[]", refund: { status: "Completed", amount: "12.50" } }).refund?.amount, 12.5);
});

test("only amounts the wallet takes are sent, and names hold no digits", () => {
  assert.deepEqual(["200", "0", "50001", "1.5", "", "abc", " 50000 "].map(readTopUp), [200, null, null, null, null, null, 50000]);
  assert.equal(onlyLetters("As4ha 9R@ao"), "Asha Rao");
  assert.equal(onlyLetters("O'Neil-Rao Jr."), "O'Neil-Rao Jr.");
  assert.equal(onlyLetters("ఆశా"), "ఆశా");
});
