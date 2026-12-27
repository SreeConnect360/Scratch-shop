import type { RazorpayWebhookEvent } from "./supabase-razorpay-webhooks";

type Tone = "neutral" | "accent" | "success" | "warn" | "danger";

/** What each Razorpay message means for the shop. Longer names first, so the closest one wins. */
const MEANINGS: readonly [prefix: string, label: string, tone: Tone][] = [
  ["payment.dispute.won", "Dispute won", "success"],
  ["payment.dispute.lost", "Dispute lost", "danger"],
  ["payment.dispute.closed", "Dispute closed", "neutral"],
  ["payment.dispute", "Dispute open", "warn"],
  ["payment.downtime.resolved", "Bank problem solved", "success"],
  ["payment.downtime", "Bank problem", "warn"],
  ["payment.captured", "Payment received", "success"],
  ["payment.authorized", "Payment approved by bank", "accent"],
  ["payment.failed", "Payment failed", "danger"],
  ["refund.processed", "Refund sent", "success"],
  ["refund.failed", "Refund failed", "danger"],
  ["refund", "Refund started", "accent"],
  ["order.paid", "Order paid", "success"],
  ["settlement.processed", "Paid to your bank", "success"],
];

export function describePaymentMessage({ event_type: type }: Pick<RazorpayWebhookEvent, "event_type">): { label: string; tone: Tone } {
  const match = MEANINGS.find(([prefix]) => type.startsWith(prefix));
  if (match) return { label: match[1], tone: match[2] };
  const words = type.replace(/[._]+/g, " ").trim();
  return { label: words.charAt(0).toUpperCase() + words.slice(1), tone: "neutral" };
}
