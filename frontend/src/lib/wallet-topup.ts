import { apiPost } from "./auth-session";
import { payOnline } from "./pay";
import type { PortalUser } from "./portal-state";

export const SMALLEST_TOP_UP = 1;
export const LARGEST_TOP_UP = 50_000;
export const TOP_UP_CHOICES = [200, 500, 1000, 2000] as const;

/** Whole rupees only, or null when the box holds no amount that can be added. */
export function readTopUp(typed: string): number | null {
  if (!/^\d+$/.test(typed.trim())) return null;
  const amount = Number(typed);
  return amount >= SMALLEST_TOP_UP && amount <= LARGEST_TOP_UP ? amount : null;
}

const CONFIRM_ATTEMPTS = 3;
const CONFIRM_DELAY_MS = 1500;

/** Pays through Razorpay and returns the new wallet balance, or null when the customer closed the payment. */
export async function addMoneyToWallet(user: PortalUser, amount: number, onFailed: (reason: string) => void): Promise<number | null> {
  const opened = await apiPost<{ orderId: string; amount: number; currency: string }>("/api/wallet/topup", { amount });
  const paid = await payOnline({ ...opened, description: "Money for your ReeVibes wallet", payer: user, onFailed });
  if (!paid) return null;
  for (let attempt = 1; ; attempt++) {
    try {
      const { walletBalance } = await apiPost<{ walletBalance: number }>("/api/wallet/topup/confirm", paid);
      return Number(walletBalance);
    } catch (error) {
      if (attempt < CONFIRM_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, CONFIRM_DELAY_MS * attempt));
        continue;
      }
      console.error("A wallet payment could not be confirmed yet:", error);
      // Razorpay also tells the store itself, so the money is not lost.
      throw new Error(`Your payment went through and is added to your wallet within a few minutes. Payment ID: ${paid.razorpay_payment_id}`);
    }
  }
}
