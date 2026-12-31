import { apiGet, apiPost, apiPut, fetchDocumentUrl } from "./auth-session";

export interface OrderItem {
  productId: string;
  name: string;
  image?: string;
  price: string | number;
  qty: number;
  selectedSize?: string;
  sizeBreakdown?: Record<string, number>;
}

export interface AdminOrder {
  id: string;
  userId: string;
  customerName: string;
  date: string;
  items: OrderItem[];
  total: number;
  status: string;
  address: string;
  paymentStatus?: string;
  paymentMethod?: string;
  razorpayPaymentId?: string;
  razorpayAmountPaid?: number;
  walletAmountUsed?: number;
  trackingNumber?: string;
  courierPartner?: string;
  estimatedDeliveryDate?: string;
  deliveryDate?: string;
  shiprocketOrderId?: string;
  statusHistoryJson?: string;
  cancelReason?: string;
  cancelNote?: string;
  /** Sent with a courier the store booked itself. */
  ownCourier?: boolean;
  trackingUrl?: string;
  paymentDetail?: string;
  refundStatus?: string;
  refundAmount?: number;
  refundTo?: string;
  refundReference?: string;
  refundProblem?: string;
}

export interface OwnParcel {
  courier: string;
  trackingNumber: string;
  trackingUrl: string;
}

/** An order or return exactly as the server stored it. */
export type SavedRecord = Record<string, unknown> & { id: string; status: string };

export interface ShippingAddress {
  name: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
}

export interface Parcel {
  weight: number;
  length: number;
  breadth: number;
  height: number;
}

export interface ShipmentDraft {
  address: ShippingAddress;
  missing: string[];
  email: string | null;
  cashOnDelivery: boolean;
  parcel: Parcel;
}

const orderPath = (id: string, action: string): string => `/api/orders/${encodeURIComponent(id)}/${action}`;
const returnPath = (id: string, action: string): string => `/api/returns/${encodeURIComponent(id)}/${action}`;

export const getShipmentDraft = (id: string): Promise<ShipmentDraft> => apiGet(orderPath(id, "shipment-draft"));

/** Puts the order under "New" in Shiprocket. */
export const confirmOrder = (id: string, details: ShippingAddress & Parcel): Promise<SavedRecord> =>
  apiPost(orderPath(id, "accept"), details);

export const syncOrder = (id: string): Promise<SavedRecord> => apiPost(orderPath(id, "track-shiprocket"));

export const cancelOrderAsStore = (id: string, reason: string): Promise<SavedRecord> =>
  apiPost(orderPath(id, "cancel"), { reason });

export const refundCancelledOrder = (id: string): Promise<SavedRecord> => apiPost(orderPath(id, "refund-payment"));

/** The place and the note appear in the customer's tracking list. */
export const setOrderStatus = (id: string, status: string, place = "", note = ""): Promise<SavedRecord> =>
  apiPut(orderPath(id, "status"), { status, place, note });

/** Sends the order with a courier outside Shiprocket, or corrects its number. */
export const shipWithCourier = (id: string, parcel: OwnParcel): Promise<SavedRecord> => apiPut(orderPath(id, "courier"), parcel);

export async function openOrderLabel(id: string): Promise<void> {
  const { labelUrl } = await apiGet<{ labelUrl: string }>(orderPath(id, "label"));
  openDocument(labelUrl);
}

export async function openOrderInvoice(id: string): Promise<void> {
  const { invoiceUrl } = await apiGet<{ invoiceUrl: string }>(orderPath(id, "invoice"));
  openDocument(await fetchDocumentUrl(invoiceUrl));
}

export const approveReturn = (id: string, pickup: boolean): Promise<SavedRecord> =>
  apiPost(returnPath(id, "accept"), { pickup });

export const rejectReturn = (id: string, reason: string): Promise<SavedRecord> =>
  apiPost(returnPath(id, "reject"), { reason });

export const markReturnReceived = (id: string): Promise<SavedRecord> => apiPost(returnPath(id, "receive"));

export const syncReturn = (id: string): Promise<SavedRecord> => apiPost(returnPath(id, "track-shiprocket"));

export const refundReturn = (id: string, mode: "ORIGINAL" | "WALLET"): Promise<SavedRecord> =>
  apiPost(returnPath(id, "process-refund"), { mode });

/** Browsers block a new tab that opens after waiting for the server, so fall back to this one. */
function openDocument(url: string): void {
  if (!window.open(url, "_blank", "noopener") && !url.startsWith("blob:")) window.location.assign(url);
}
