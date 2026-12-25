import assert from "node:assert/strict";
import { test } from "node:test";
import { getOrderTimeline, getReturnTimeline } from "../src/lib/customer-timeline";
import { getEditorSections, moveSection, normalizeHomepageLayout } from "../src/lib/homepage-layout";
import { getPaymentTotals, hasActiveDowntime } from "../src/lib/payment-totals";
import type { RazorpayWebhookEvent } from "../src/lib/supabase-razorpay-webhooks";

const event = (event_type: string, entity_id: string, amount = 0): RazorpayWebhookEvent => ({
  id: `${event_type}-${entity_id}`, event_type, entity_id, amount, created_at: "2026-12-25",
});

test("moves a section past the chatbot entry, which has no place in the page", () => {
  const order = ["announcement", "hero", "brandStory", "chatbot", "section-1"];
  assert.deepEqual(moveSection(order, "section-1", -1), ["announcement", "hero", "section-1", "chatbot", "brandStory"]);
});

test("leaves the order alone at either end", () => {
  const order = ["announcement", "hero", "reviews", "chatbot"];
  assert.deepEqual(moveSection(order, "hero", -1), order);
  assert.deepEqual(moveSection(order, "reviews", 1), order);
});

test("keeps saved content and custom sections, and drops retired sections from the list", () => {
  const layout = normalizeHomepageLayout({
    sectionOrder: ["hero", "liveFeed", "section-1"],
    "section-1": { name: "Festive" },
    campaign: { heading: "Winter" },
  });
  assert.equal(layout["section-1"].name, "Festive");
  assert.equal(layout.campaign.heading, "Winter");
  assert.equal(layout.sectionOrder.includes("liveFeed"), false);
  assert.deepEqual(layout.sectionOrder.slice(0, 2), ["hero", "section-1"]);
  assert.equal(getEditorSections(layout.sectionOrder).at(-1), "chatbot");
});

test("counts each payment, refund and dispute once", () => {
  const totals = getPaymentTotals([
    event("refund.processed", "r1", 200), event("refund.created", "r1", 200),
    event("order.paid", "o1", 500), event("payment.captured", "p1", 500),
    event("payment.dispute.won", "d1", 90), event("payment.dispute.created", "d1", 90),
    event("payment.dispute.created", "d2", 70),
  ]);
  assert.deepEqual(totals.captured, { count: 1, amount: 500 });
  assert.deepEqual(totals.refunded, { count: 1, amount: 200 });
  assert.deepEqual(totals.disputes, { count: 1, amount: 70 });
});

test("a resolved downtime is no longer active", () => {
  assert.equal(hasActiveDowntime([event("payment.downtime.resolved", "x"), event("payment.downtime.started", "x")]), false);
  assert.equal(hasActiveDowntime([event("payment.downtime.started", "x")]), true);
});

test("shows progress for real statuses and a notice when the parcel comes back", () => {
  assert.equal(getOrderTimeline("Delivered by tomorrow").current, 3);
  assert.equal(getOrderTimeline("Delivered").current, 4);
  assert.match(getOrderTimeline("Returned to Store").notice ?? "", /brought it back/);
  assert.equal(getReturnTimeline("Refund Processing").current, 4);
  assert.equal(getReturnTimeline("Refund Completed").current, 5);
});
