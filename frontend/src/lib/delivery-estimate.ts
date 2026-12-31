import { apiGet } from "./auth-session";
import { formatDay } from "./my-orders";

interface DeliveryEstimate {
  pincode: string;
  available: boolean;
  date: string | null;
}

export type DeliveryAnswer = { isAvailable: true; text: string } | { isAvailable: false; text: string };
/** Only what the shopper chose or typed; without it the first saved address counts. */
const CHOSEN_PINCODE = "reevibes-delivery-pincode";

export const isPincode = (text: string): boolean => /^[1-9]\d{5}$/.test(text);

/** The courier's own arrival day for a parcel from our warehouse. */
export async function checkDelivery(pincode: string): Promise<DeliveryAnswer> {
  const { available, date } = await apiGet<DeliveryEstimate>(`/api/delivery-estimate?pincode=${pincode}`);
  return available && date
    ? { isAvailable: true, text: `Order today, arrives by ${formatDay(date)}` }
    : { isAvailable: false, text: `We can't deliver to ${pincode} yet.` };
}

export function readChosenPincode(): string {
  try {
    return localStorage.getItem(CHOSEN_PINCODE) ?? "";
  } catch {
    return "";
  }
}

/** An empty pincode forgets the choice. */
export function saveChosenPincode(pincode: string): void {
  try {
    if (pincode) localStorage.setItem(CHOSEN_PINCODE, pincode);
    else localStorage.removeItem(CHOSEN_PINCODE);
  } catch (error) {
    console.warn("The pincode was not remembered:", error);
  }
}
