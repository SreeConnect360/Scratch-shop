import type { ShopCoupon, WalletGiftCard } from "./portal-state";

export const NO_LIMIT = "unlimited";
const MAX_PERCENT = 100;

/** A coupon or a gift card as typed in the admin. An empty limit or last day means there is none. */
export interface OfferDraft {
  code: string;
  value: string;
  type: ShopCoupon["type"];
  category: string;
  brand: string;
  limit: string;
  lastDay: string;
}

export type OfferProblems = Partial<Record<"code" | "value" | "limit", string>>;
export type OfferStatus = "Active" | "Paused" | "Expired" | "Used up";

export const BLANK_OFFER: OfferDraft = { code: "", value: "", type: "percentage", category: "", brand: "", limit: "", lastDay: "" };

const hasLimit = (limit: number | undefined): limit is number => limit !== undefined && limit > 0;
const hasLastDay = (day: string | undefined): day is string => Boolean(day) && day !== NO_LIMIT;

export function couponToDraft(coupon: ShopCoupon): OfferDraft {
  return {
    code: coupon.code,
    value: String(coupon.discount),
    type: coupon.type,
    category: coupon.productType ?? "",
    brand: coupon.brand ?? "",
    limit: hasLimit(coupon.usageLimit) ? String(coupon.usageLimit) : "",
    lastDay: hasLastDay(coupon.expiryDate) ? coupon.expiryDate : "",
  };
}

export function giftCardToDraft(card: WalletGiftCard): OfferDraft {
  return {
    ...BLANK_OFFER,
    code: card.code,
    value: String(card.amount),
    type: "wallet",
    limit: card.usageType === "custom" && hasLimit(card.usageLimit) ? String(card.usageLimit) : "",
    lastDay: card.validityType === "custom" && hasLastDay(card.expiryDate) ? card.expiryDate : "",
  };
}

export function draftToCoupon(draft: OfferDraft) {
  return {
    code: draft.code.trim().toUpperCase(),
    discount: Number(draft.value),
    type: draft.type,
    expiryDate: draft.lastDay || NO_LIMIT,
    usageLimit: draft.limit ? Number(draft.limit) : -1,
    userEligibility: "All",
    productType: draft.category.trim(),
    brand: draft.brand.trim(),
  };
}

export function draftToGiftCard(draft: OfferDraft) {
  return {
    code: draft.code.trim().toUpperCase(),
    amount: Number(draft.value),
    usageType: draft.limit ? "custom" as const : "unlimited" as const,
    usageLimit: draft.limit ? Number(draft.limit) : undefined,
    validityType: draft.lastDay ? "custom" as const : "unlimited" as const,
    expiryDate: draft.lastDay || undefined,
  };
}

/** `takenCodes` are the codes of the other coupons or gift cards. */
export function getOfferProblems(draft: OfferDraft, takenCodes: readonly string[]): OfferProblems {
  const problems: OfferProblems = {};
  const code = draft.code.trim().toUpperCase();
  const value = Number(draft.value);
  if (!/^[A-Z0-9_-]+$/.test(code)) problems.code = "Use letters and numbers, without spaces.";
  else if (takenCodes.some((taken) => taken.toUpperCase() === code)) problems.code = "This code is already in use.";
  if (!(value > 0)) problems.value = "Enter a number above 0.";
  else if (draft.type === "percentage" && value > MAX_PERCENT) problems.value = "A discount cannot be more than 100%.";
  if (draft.limit && !/^[1-9]\d*$/.test(draft.limit.trim())) problems.limit = "Enter a whole number, or leave it empty.";
  return problems;
}

export function getOfferStatus(offer: { isOn: boolean; lastDay?: string; limit?: number; used?: number }, today: string): OfferStatus {
  if (hasLastDay(offer.lastDay) && today > offer.lastDay) return "Expired";
  if (hasLimit(offer.limit) && (offer.used ?? 0) >= offer.limit) return "Used up";
  return offer.isOn ? "Active" : "Paused";
}
