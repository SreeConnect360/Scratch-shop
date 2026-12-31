export interface CustomerTimeline {
  steps: readonly string[];
  /** Index of the last step reached. */
  current: number;
  /** Set when the usual steps no longer apply; shown instead of them. */
  notice?: string;
}

const ORDER_STEPS = ["Order placed", "Confirmed", "Shipped", "Out for delivery", "Delivered"] as const;
const RETURN_STEPS = ["Requested", "Approved", "Pickup scheduled", "On its way back", "Item received", "Refunded"] as const;

const ORDER_PROGRESS: Record<string, number> = {
  accepted: 1, confirmed: 1, "ready to ship": 1, "ready to dispatch": 1, "pickup scheduled": 1,
  shipped: 2, "in transit": 2, "in-transit": 2,
  "out for delivery": 3, "delivered by today": 3, "delivered by tomorrow": 3,
  delivered: 4, completed: 4,
};

const ORDER_NOTICES: Record<string, string> = {
  cancelled: "This order was cancelled.",
  rejected: "This order was cancelled by the store.",
  declined: "This order was cancelled by the store.",
  refunded: "This order was refunded.",
  returned: "This order was returned.",
  "returning to store": "The courier could not deliver this parcel. It is on its way back to us.",
  "returned to store": "The courier could not deliver this parcel and brought it back to us. We will contact you.",
};

const RETURN_PROGRESS: Record<string, number> = {
  "return requested": 0, "under review": 0,
  "return approved": 1, approved: 1, "pickup cancelled": 1,
  "pickup scheduled": 2,
  "in transit": 3,
  "item received": 4, "refund processing": 4, "refund failed": 4,
  "refund completed": 5, "refund processed": 5, refunded: 5,
};

export function getOrderTimeline(status: string | undefined): CustomerTimeline {
  const key = (status ?? "").trim().toLowerCase();
  return { steps: ORDER_STEPS, current: ORDER_PROGRESS[key] ?? 0, notice: ORDER_NOTICES[key] };
}

const REFUND_STEPS = ["Order cancelled", "Refund started", "Refunded"] as const;

export function getRefundTimeline(status: string): CustomerTimeline {
  return { steps: REFUND_STEPS, current: status === "Completed" ? REFUND_STEPS.length - 1 : 1 };
}

export function getReturnTimeline(status: string | undefined): CustomerTimeline {
  return { steps: RETURN_STEPS, current: RETURN_PROGRESS[(status ?? "").trim().toLowerCase()] ?? 0 };
}
