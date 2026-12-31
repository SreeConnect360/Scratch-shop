import { apiGet, apiPost } from "./auth-session";
import { photoList } from "./photo-address";

/** What a customer may see of an order. The server leaves out how the store ships it. */
export interface OrderLine {
  productId: string;
  name: string;
  image?: string;
  price: string | number;
  qty: number;
  selectedSize?: string;
  sizeBreakdown?: Record<string, number>;
}

export interface TrackingEvent {
  at: string | null;
  title: string;
  place: string | null;
}

/** Money on its way back after a cancelled order. */
export interface OrderRefund {
  status: "Processing" | "Completed" | "Failed";
  amount: number;
  /** "ReeVibes Wallet", or what was paid with, such as "UPI (name@bank)". */
  to: string | null;
  reference: string | null;
  startedAt: string | null;
  doneAt: string | null;
}

export interface MyOrder {
  id: string;
  status: string;
  lines: OrderLine[];
  total: number;
  placedAt: string | null;
  deliveredAt: string | null;
  expectedDate: string | null;
  courierPartner: string | null;
  trackingNumber: string | null;
  /** The courier's own page, for parcels the store booked itself. */
  trackingUrl: string | null;
  paymentMethod: string | null;
  paymentStatus: string | null;
  paymentDetail: string | null;
  refund: OrderRefund | null;
  walletAmountUsed: number;
  razorpayAmountPaid: number;
  cancelReason: string | null;
  deliverTo: { name: string; phone: string; street: string; city: string; state: string; pincode: string };
  events: TrackingEvent[];
}

export interface MyReturn {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  status: string;
  reason: string;
  comment: string | null;
  photos: string[];
  selectedSize: string | null;
  qty: number;
  refundAmount: number;
  refundMethod: string | null;
  refundDate: string | null;
  refundReference: string | null;
  rejectionReason: string | null;
  pickupDate: string | null;
  returnCourier: string | null;
  returnAwb: string | null;
  requestedAt: string | null;
  events: TrackingEvent[];
}

export interface MyReview {
  id: string;
  rating: number;
  comment: string;
  photos: string[];
}

/** A piece that was delivered, with the customer's review if they wrote one. */
export interface MyPurchase {
  orderId: string;
  productId: string;
  name: string;
  image: string;
  review: MyReview | null;
}

export interface ReviewDraft {
  productId: string;
  rating: number;
  comment: string;
  photos: string[];
}

export interface ReturnDraft {
  orderId: string;
  productId: string;
  productName: string;
  selectedSize?: string;
  qty: number;
  reason: string;
  comment: string;
  photos: string[];
  refundMethod: string;
}

type Raw = Record<string, any>;

function readLines(saved: unknown): OrderLine[] {
  try {
    const lines = typeof saved === "string" ? JSON.parse(saved) : saved;
    return Array.isArray(lines) ? lines : [];
  } catch {
    return [];
  }
}

export const readOrder = (raw: Raw): MyOrder => ({
  ...(raw as MyOrder),
  lines: readLines(raw.itemsJson),
  total: Number(raw.total) || 0,
  walletAmountUsed: Number(raw.walletAmountUsed) || 0,
  razorpayAmountPaid: Number(raw.razorpayAmountPaid) || 0,
  events: raw.events ?? [],
  refund: raw.refund ? { ...raw.refund, amount: Number(raw.refund.amount) || 0 } : null,
});

export const readReturn = (raw: Raw): MyReturn => ({
  ...(raw as MyReturn),
  photos: photoList(raw.images),
  qty: Number(raw.qty) || 1,
  refundAmount: Number(raw.refundAmount) || 0,
  refundReference: raw.razorpayRefundId ?? raw.walletTransactionId ?? raw.refundTransactionId ?? null,
  events: raw.events ?? [],
});

const readPurchase = (raw: Raw): MyPurchase => ({
  ...(raw as MyPurchase),
  review: raw.review ? { ...raw.review, comment: raw.review.comment ?? "", photos: photoList(raw.review.images) } : null,
});

export const fetchMyOrders = async (): Promise<MyOrder[]> => (await apiGet<Raw[]>("/api/orders")).map(readOrder);
export const fetchMyReturns = async (): Promise<MyReturn[]> =>
  (await apiGet<Raw[]>("/api/returns")).map(readReturn).sort((a, b) => (b.requestedAt ?? "").localeCompare(a.requestedAt ?? ""));
export const fetchMyPurchases = async (): Promise<MyPurchase[]> => (await apiGet<Raw[]>("/api/reviews/mine")).map(readPurchase);

/** Asks the courier where the parcel is now. */
export const refreshOrder = async (id: string): Promise<MyOrder> =>
  readOrder(await apiPost<Raw>(`/api/orders/${encodeURIComponent(id)}/refresh`));
export const refreshReturn = async (id: string): Promise<MyReturn> =>
  readReturn(await apiPost<Raw>(`/api/returns/${encodeURIComponent(id)}/refresh`));

export const cancelMyOrder = async (id: string, reason: string, note: string): Promise<MyOrder> =>
  readOrder(await apiPost<Raw>(`/api/orders/${encodeURIComponent(id)}/cancel`, { reason, note }));
export async function saveReview(draft: ReviewDraft): Promise<MyReview> {
  const saved = await apiPost<Raw>("/api/reviews", draft);
  return { id: String(saved.id), rating: draft.rating, comment: draft.comment, photos: draft.photos };
}
export const requestReturn = async (draft: ReturnDraft): Promise<MyReturn> => readReturn(await apiPost<Raw>("/api/returns", draft));

const RETURN_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const CANCELLABLE = new Set(["processing", "pending", "pending approval", "order placed", "placed"]);
const SETTLED = new Set(["delivered", "cancelled", "refunded", "returned to store"]);
const SETTLED_RETURNS = new Set(["refund completed", "rejected"]);

const lower = (text: string | null | undefined): string => (text ?? "").trim().toLowerCase();
export const isDelivered = ({ status }: MyOrder): boolean => lower(status) === "delivered";
export const isCancelled = ({ status }: MyOrder): boolean => lower(status) === "cancelled" || lower(status) === "refunded";
export const canCancel = ({ status }: MyOrder): boolean => CANCELLABLE.has(lower(status));
export const isOnItsWay = ({ status }: MyOrder): boolean => !SETTLED.has(lower(status));
export const isReturnOpen = ({ status }: MyReturn): boolean => !SETTLED_RETURNS.has(lower(status));

/** Whole days left to ask for a return; 0 when it is too late or nothing arrived yet. */
export function returnDaysLeft(order: MyOrder, now: number): number {
  if (!isDelivered(order) || !order.deliveredAt) return 0;
  const left = Date.parse(order.deliveredAt) + RETURN_DAYS * DAY_MS - now;
  return left > 0 ? Math.ceil(left / DAY_MS) : 0;
}

const toRupees = (price: string | number): number => Number(String(price).replace(/[^0-9.]/g, "")) || 0;
export const unitsOf = ({ qty, sizeBreakdown }: OrderLine): number => {
  const several = Object.values(sizeBreakdown ?? {}).reduce((sum, units) => sum + units, 0);
  return several || qty || 1;
};
export const lineTotal = (line: OrderLine): number => toRupees(line.price) * unitsOf(line);
export const sizesOf = ({ selectedSize, sizeBreakdown }: OrderLine): string => {
  const several = Object.entries(sizeBreakdown ?? {}).filter(([, units]) => units > 0);
  return several.length > 1 ? several.map(([size, units]) => `${size} × ${units}`).join(", ") : several[0]?.[0] ?? selectedSize ?? "M";
};

/** What was paid for these pieces: a coupon on the whole bag lowers each by the same share. The server does the same sum. */
export function refundFor(order: MyOrder, line: OrderLine, units: number): number {
  const listed = order.lines.reduce((sum, other) => sum + lineTotal(other), 0);
  const paid = order.walletAmountUsed + order.razorpayAmountPaid || order.total;
  if (listed <= 0) return Math.min(paid, order.total);
  return Math.min(paid, Math.round((toRupees(line.price) * units * Math.min(paid, order.total) * 100) / listed) / 100);
}

/** Pieces of this order that could still be sent back. */
export function returnableUnits(line: OrderLine, order: MyOrder, returns: readonly MyReturn[]): number {
  const back = returns
    .filter((other) => other.orderId === order.id && other.productId === line.productId && lower(other.status) !== "rejected"
      && (!other.selectedSize || !line.selectedSize || other.selectedSize === line.selectedSize))
    .reduce((sum, { qty }) => sum + qty, 0);
  return Math.max(0, unitsOf(line) - back);
}

const DAY_FORMAT: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" };
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function formatDay(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-IN", { ...DAY_FORMAT, timeZone: DATE_ONLY.test(value) ? "UTC" : "Asia/Kolkata" });
}

export function formatMoment(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

/** Where the parcel was seen last, while it is still travelling. */
export function placeOf(order: MyOrder): string | null {
  return isOnItsWay(order) ? order.events.find(({ place }) => place)?.place ?? null : null;
}

/** The one line people look for: where is it, or when does it come. */
export function headlineOf(order: MyOrder, today: string): string {
  const status = lower(order.status);
  if (status === "delivered") return order.deliveredAt ? `Delivered ${formatDay(order.deliveredAt)}` : "Delivered";
  if (status === "cancelled") return "Cancelled";
  if (status === "refunded") return "Refunded";
  if (status === "returning to store") return "Coming back to us";
  if (status === "returned to store") return "Back at our warehouse";
  if (status === "out for delivery") return "Arriving today";
  if (!order.expectedDate) return order.trackingNumber ? "On its way to you" : "Getting your order ready";
  return order.expectedDate < today ? "Running late, arriving soon" : `Arriving ${formatDay(order.expectedDate)}`;
}

export const todayInIndia = (now = new Date()): string => now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export const formatMoney = (amount: number): string => `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
