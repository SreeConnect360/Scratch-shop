import { apiGet } from "./auth-session";
import { formatDay } from "./my-orders";

interface DeliveryEstimate {
  pincode: string;
  available: boolean;
  date: string | null;
}

export type DeliveryAnswer = { isAvailable: true; text: string } | { isAvailable: false; text: string };
const SAVED_PINCODE = "reevibes-pincode";

export const isPincode = (text: string): boolean => /^[1-9]\d{5}$/.test(text);

/** The courier's own arrival day for a parcel from our warehouse. */
export async function checkDelivery(pincode: string): Promise<DeliveryAnswer> {
  const { available, date } = await apiGet<DeliveryEstimate>(`/api/delivery-estimate?pincode=${pincode}`);
  return available && date
    ? { isAvailable: true, text: `Order today, arrives by ${formatDay(date)}` }
    : { isAvailable: false, text: `We can't deliver to ${pincode} yet.` };
}

export function readSavedPincode(): string {
  try {
    return localStorage.getItem(SAVED_PINCODE) ?? "";
  } catch {
    return "";
  }
}

export function savePincode(pincode: string): void {
  try {
    localStorage.setItem(SAVED_PINCODE, pincode);
  } catch (error) {
    console.warn("The pincode was not remembered:", error);
  }
}
