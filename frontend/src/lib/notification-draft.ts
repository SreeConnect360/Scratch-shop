import { getProductPricing } from "./product-pricing";
import { getProductSlug } from "./slug";
import { toShopPath } from "./shop-links";

export type AdminNotificationKind = "product" | "coupon" | "info";

/** What the admin is about to send. */
export interface NotificationDraft {
  kind: AdminNotificationKind;
  /** The product's id or the coupon's code. */
  itemId: string;
  title: string;
  body: string;
  link: string;
  image: string;
  /** Empty for every customer. */
  userId: string;
}

export const MAX_TITLE = 120;
export const MAX_BODY = 500;

export const SHOP_PAGES = [
  { path: "", label: "No page" },
  { path: "/", label: "Homepage" },
  { path: "/categories", label: "All fashion" },
  { path: "/categories?tag=New", label: "New arrivals" },
  { path: "/categories?tag=Trending", label: "Trending" },
  { path: "/categories?view=collections", label: "Collections" },
  { path: "/cart", label: "Their bag" },
  { path: "/wishlist", label: "Their wishlist" },
  { path: "/account?tab=orders", label: "Their orders" },
  { path: "/account?tab=coupons", label: "Coupons and wallet" },
] as const;

export const blankDraft = (kind: AdminNotificationKind): NotificationDraft => ({
  kind, itemId: "", title: "", body: "", link: "", image: "", userId: "",
});

type DraftProduct = { id: string; name: string; image?: string; slug?: string } & Parameters<typeof getProductPricing>[0];

/** Fills in the message for a product; the admin can still change every word. */
export function draftForProduct(product: DraftProduct): Partial<NotificationDraft> {
  const { price, originalPrice, percentOff } = getProductPricing(product);
  return {
    itemId: product.id,
    title: product.name.slice(0, MAX_TITLE),
    body: originalPrice ? `Now ${price} instead of ${originalPrice} (${percentOff}% off).` : `Have a look, for ${price}.`,
    link: `/product/${getProductSlug(product)}`,
    image: product.image ?? "",
  };
}

interface DraftCoupon {
  code: string;
  discount: number;
  type?: string;
  expiryDate?: string;
}

export function draftForCoupon({ code, discount, type, expiryDate }: DraftCoupon): Partial<NotificationDraft> {
  const rupees = `₹${discount.toLocaleString("en-IN")}`;
  const worth = type === "percentage" ? `${discount}% off` : type === "wallet" ? `${rupees} back in your wallet` : `${rupees} off`;
  const ends = expiryDate && expiryDate !== "unlimited"
    ? ` Valid until ${new Date(`${expiryDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}.`
    : "";
  return { itemId: code, title: `${worth} with code ${code}`, body: `Enter ${code} in your bag before you pay.${ends}`, link: "/categories", image: "" };
}

/** Why the message can't be sent yet, or null when it can. */
export function findDraftProblem({ kind, itemId, title, body, link, image }: NotificationDraft): string | null {
  if (kind === "product" && !itemId) return "Choose the product this is about.";
  if (kind === "coupon" && !itemId) return "Choose the coupon this is about.";
  if (!title.trim()) return "Write a title.";
  if (title.trim().length > MAX_TITLE) return `Keep the title under ${MAX_TITLE} characters.`;
  if (body.trim().length > MAX_BODY) return `Keep the message under ${MAX_BODY} characters.`;
  if (link && !/^\/(?!\/)/.test(toShopPath(link))) return "The page must be one of this shop's pages.";
  if (image.trim() && !/^https:\/\//i.test(image.trim())) return "The picture must be a link that starts with https://.";
  return null;
}
