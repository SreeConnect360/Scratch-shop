import type { RazorpayWebhookEvent } from "./supabase-razorpay-webhooks";

export interface PaymentTotal {
  count: number;
  amount: number;
}

/**
 * Razorpay sends several events for one payment, refund or dispute (created, processed, updated…).
 * Events arrive newest first, so the first one seen for each id is its current state.
 */
function getLatestPerEntity(events: readonly RazorpayWebhookEvent[], prefix: string): RazorpayWebhookEvent[] {
  const latest = new Map<string, RazorpayWebhookEvent>();
  for (const event of events) {
    const key = event.entity_id || event.event_id || event.id;
    if (event.event_type.startsWith(prefix) && !latest.has(key)) latest.set(key, event);
  }
  return [...latest.values()];
}

function sum(events: readonly RazorpayWebhookEvent[]): PaymentTotal {
  return { count: events.length, amount: events.reduce((total, event) => total + (event.amount || 0), 0) };
}

export function getPaymentTotals(events: readonly RazorpayWebhookEvent[]) {
  const ofType = (type: string) => events.filter((event) => event.event_type === type);
  const openDisputes = getLatestPerEntity(events, "payment.dispute.").filter(
    (event) => !/\.(won|lost|closed)$/.test(event.event_type),
  );
  return {
    captured: sum(getLatestPerEntity(ofType("payment.captured"), "payment.")),
    refunded: sum(getLatestPerEntity(ofType("refund.processed"), "refund.")),
    disputes: sum(openDisputes),
    settlements: sum(getLatestPerEntity(ofType("settlement.processed"), "settlement.")),
  };
}

/** True while the newest downtime notice says a bank network is down. */
export function hasActiveDowntime(events: readonly RazorpayWebhookEvent[]): boolean {
  return getLatestPerEntity(events, "payment.downtime.").some((event) => !event.event_type.endsWith(".resolved"));
}
