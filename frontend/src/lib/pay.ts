import { askApp, isInApp, type AppPayment } from "./native-app";
import { loadRazorpay } from "./razorpay";

interface Payer {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
}

interface PaymentRequest {
  /** The payment the server opened with Razorpay. Its amount decides, not this page. */
  orderId: string;
  amount: number;
  currency: string;
  description: string;
  payer: Payer;
  onFailed: (reason: string) => void;
}

const LIVE_HOSTS = ["reevibes.com", "www.reevibes.com", "shop.reevibes.com"];
const LIVE_KEY = "rzp_live_TD6rmV4Xstddju";
const TEST_KEY = "rzp_test_TD5IJ7If16ZHbr";

const getKey = (): string =>
  import.meta.env.VITE_VITE_RAZORPAY_KEY_ID || import.meta.env.VITE_RAZORPAY_KEY_ID ||
  (LIVE_HOSTS.includes(window.location.hostname) ? LIVE_KEY : TEST_KEY);

/** Opens Razorpay. Null when the customer closed it without paying. */
export async function payOnline({ orderId, amount, currency, description, payer, onFailed }: PaymentRequest): Promise<AppPayment | null> {
  const payment = {
    key: getKey(),
    amount,
    currency,
    name: "ReeVibes",
    description,
    image: "https://reevibes.com/favicon.png",
    order_id: orderId,
    prefill: { name: `${payer.firstName} ${payer.lastName}`.trim(), email: payer.email, contact: payer.phone || "" },
    theme: { color: "#D4AF37" },
  };
  if (isInApp()) return askApp("pay", payment);
  await loadRazorpay();
  return new Promise((resolve) => {
    const checkout = new (window as any).Razorpay({
      ...payment,
      handler: (paid: AppPayment) => resolve(paid),
      modal: { ondismiss: () => resolve(null) },
    });
    // The window stays open so another way of paying can be tried.
    checkout.on("payment.failed", (response: any) => onFailed(response?.error?.description || "The payment did not go through."));
    checkout.open();
  });
}
