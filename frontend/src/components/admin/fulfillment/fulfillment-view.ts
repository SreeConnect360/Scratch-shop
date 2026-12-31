import type { ReturnRequest } from "@/lib/portal-state";
import type { AdminOrder, OrderItem } from "@/lib/fulfillment";

export const SHIPROCKET_ORDERS_URL = "https://app.shiprocket.in/seller/orders/new";

export type OrderStage = "confirm" | "book" | "moving" | "delivered" | "closed";
export type ReturnStage = "review" | "collect" | "refund" | "done";
export type Tone = "neutral" | "accent" | "success" | "warn" | "danger";

interface Stage<T extends string> {
  id: T;
  label: string;
  hint: string;
  empty: string;
}

export const ORDER_STAGES: readonly Stage<OrderStage>[] = [
  { id: "confirm", label: "To confirm", hint: "Check the address, then send the order with Shiprocket or your own courier.", empty: "No orders are waiting for you." },
  { id: "book", label: "In Shiprocket", hint: "Choose the courier in Shiprocket. The tracking number arrives here by itself.", empty: "Confirmed orders appear here until a courier collects them." },
  { id: "moving", label: "On the way", hint: "With the courier. Statuses update by themselves.", empty: "No parcels are travelling right now." },
  { id: "delivered", label: "Delivered", hint: "Customers can ask for a return from here.", empty: "No delivered orders yet." },
  { id: "closed", label: "Cancelled", hint: "Cancelled, refunded and returned orders.", empty: "No cancelled orders." },
];

export const RETURN_STAGES: readonly Stage<ReturnStage>[] = [
  { id: "review", label: "To review", hint: "Read the reason and photos, then approve or refuse.", empty: "No return requests are waiting." },
  { id: "collect", label: "Coming back", hint: "Book the pickup in Shiprocket. Mark it received when the parcel reaches you.", empty: "No returns are on their way back." },
  { id: "refund", label: "To refund", hint: "The item is with you. Check it, then refund.", empty: "No refunds are waiting." },
  { id: "done", label: "Finished", hint: "Refunded and refused returns.", empty: "No finished returns yet." },
];

const ORDER_STAGE_BY_STATUS: Record<string, OrderStage> = {
  "shipment cancelled": "confirm",
  accepted: "book", "ready to ship": "book", "pickup scheduled": "book", "ready to dispatch": "book",
  shipped: "moving", "in transit": "moving", "in-transit": "moving", "out for delivery": "moving",
  "delivered by today": "moving", "delivered by tomorrow": "moving", "returning to store": "moving",
  delivered: "delivered",
  cancelled: "closed", refunded: "closed", returned: "closed", "returned to store": "closed", rejected: "closed", declined: "closed",
};

const RETURN_STAGE_BY_STATUS: Record<string, ReturnStage> = {
  "return approved": "collect", "pickup scheduled": "collect", "in transit": "collect",
  "item received": "refund", "refund failed": "refund",
  "refund processing": "done", "refund completed": "done", "refund processed": "done", refunded: "done", rejected: "done",
};

/** An accepted order without a Shiprocket number never reached Shiprocket, so it still needs confirming. */
export function getOrderStage(order: AdminOrder): OrderStage {
  const stage = ORDER_STAGE_BY_STATUS[order.status.toLowerCase()] ?? "confirm";
  return stage === "book" && !order.shiprocketOrderId && !order.ownCourier ? "confirm" : stage;
}

export function getReturnStage(request: ReturnRequest): ReturnStage {
  return RETURN_STAGE_BY_STATUS[request.status.toLowerCase()] ?? "review";
}

/** Approved by an older version of the site without ever reaching Shiprocket. */
export function isPickupMissing(request: ReturnRequest): boolean {
  return ["Return Approved", "Pickup Scheduled"].includes(request.status) && !request.shiprocketReturnOrderId;
}

export function getStatusTone(status: string): Tone {
  const text = status.toLowerCase();
  if (/cancel|reject|fail|declin/.test(text)) return "danger";
  if (/completed|^delivered$|^refunded$/.test(text)) return "success";
  if (/processing|pending|request|review|received|returning|returned/.test(text)) return "warn";
  return "accent";
}

export function isCashOnDelivery(order: AdminOrder): boolean {
  return /cod|cash/i.test(order.paymentMethod ?? "");
}

/** What a cancelled order still owes the customer. Refunds go by themselves; this is for those that did not. */
export function getRefundDue(order: AdminOrder): number {
  if (order.status.toLowerCase() !== "cancelled") return 0;
  if (order.refundStatus) return ["Failed", "Pending"].includes(order.refundStatus) ? (order.razorpayAmountPaid ?? 0) : 0;
  const paid = (order.paymentStatus ?? "").toLowerCase();
  if (paid === "refunded") return 0;
  const online = order.razorpayPaymentId ? (order.razorpayAmountPaid ?? 0) : 0;
  const wallet = order.walletAmountUsed || (/^reevibes wallet$/i.test(order.paymentMethod ?? "") ? order.total : 0);
  return online + (paid.includes("refunded") ? 0 : wallet);
}

/** How the refund of a cancelled order is going, in one line. Null when nothing is being paid back. */
export function describeRefund(order: AdminOrder): { text: string; isProblem: boolean } | null {
  const amount = formatRupees(order.refundAmount);
  const to = order.refundTo ?? "the customer";
  switch (order.refundStatus) {
    case "Completed": return { text: `${amount} refunded to ${to}. Reference ${order.refundReference ?? "—"}.`, isProblem: false };
    case "Processing": return { text: `Razorpay is sending ${amount} back to ${to}. Reference ${order.refundReference ?? "—"}.`, isProblem: false };
    case "Pending": return { text: `The refund of ${amount} waits and is tried again every 30 minutes. ${order.refundProblem ?? ""}`, isProblem: true };
    case "Failed": return { text: `The refund of ${amount} came back. ${order.refundProblem ?? ""} Check the payment in Razorpay, then try again.`, isProblem: true };
    default: return null;
  }
}

export function describePayment(order: AdminOrder): string {
  if (isCashOnDelivery(order)) return order.paymentStatus === "Paid" ? "Cash collected" : "Cash on delivery";
  const online = order.razorpayAmountPaid ?? 0;
  const wallet = order.walletAmountUsed ?? 0;
  // Orders placed before 2027 could be paid from both.
  const method = online > 0 && wallet > 0 ? "Razorpay + wallet" : wallet > 0 || /wallet/i.test(order.paymentMethod ?? "") ? "Wallet" : "Razorpay";
  return `${method} · ${order.paymentStatus ?? "Paid"}`;
}

export function getUnits(item: OrderItem): number {
  const breakdown = Object.values(item.sizeBreakdown ?? {});
  return breakdown.length > 0 ? breakdown.reduce((sum, count) => sum + Number(count), 0) : Number(item.qty) || 1;
}

export function describeSizes(item: OrderItem): string {
  const breakdown = Object.entries(item.sizeBreakdown ?? {});
  return breakdown.length > 0 ? breakdown.map(([size, count]) => `${size} × ${count}`).join(", ") : `${item.selectedSize ?? "M"} × ${getUnits(item)}`;
}

export function summarizeItems(order: AdminOrder): string {
  const [first] = order.items;
  if (!first) return "No items recorded";
  return order.items.length > 1 ? `${first.name} + ${order.items.length - 1} more` : `${first.name} (${describeSizes(first)})`;
}

const RUPEES = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
export const formatRupees = (amount: number | undefined): string => RUPEES.format(amount ?? 0);

const DATE_TIME = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
export function formatWhen(value: string | undefined): string {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? DATE_TIME.format(date) : "—";
}

export const getTrackingUrl = (awb: string): string => `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`;
