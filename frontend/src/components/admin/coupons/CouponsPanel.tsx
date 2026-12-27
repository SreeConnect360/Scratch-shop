import { useState } from "react";
import { Pause, Pencil, Play, Trash2 } from "lucide-react";
import { AdminCard, StatusChip } from "@/components/layout/AdminCommon";
import type { Product } from "@/lib/data";
import {
  BLANK_OFFER, couponToDraft, draftToCoupon, draftToGiftCard, getOfferStatus, giftCardToDraft, NO_LIMIT,
  type OfferDraft, type OfferStatus,
} from "@/lib/offer-draft";
import type { usePortal } from "@/lib/portal-state";
import { ICON_BUTTON_CLASS } from "../AdminField";
import { ConfirmDialog } from "../ConfirmDialog";
import { ActionButton, StageTabs, useAction } from "../fulfillment/shared";
import { OfferEditor } from "./OfferEditor";

type Kind = "coupon" | "gift";
type Portal = ReturnType<typeof usePortal>;

const KINDS = [
  { id: "coupon", label: "Coupons" },
  { id: "gift", label: "Gift cards" },
] as const satisfies readonly { id: Kind; label: string }[];
const EMPTY_TEXT: Record<Kind, string> = {
  coupon: "No coupons yet. Shoppers enter a coupon code at checkout.",
  gift: "No gift cards yet. Shoppers enter a gift card code in their account to add money to their wallet.",
};

/** One row of either list, so both look and work the same. */
interface Offer {
  key: string;
  code: string;
  worth: string;
  scope: string;
  used: number;
  limit?: number;
  lastDay?: string;
  status: OfferStatus;
  isOn: boolean;
  draft: OfferDraft;
}

interface CouponsPanelProps extends Pick<
  Portal,
  "addCoupon" | "updateCoupon" | "removeCoupon" | "toggleCouponActive" | "addWalletGiftCard" | "updateWalletGiftCard" | "toggleWalletGiftCardStatus" | "deleteWalletGiftCard"
> {
  coupons: Portal["state"]["coupons"];
  giftCards: Portal["state"]["walletGiftCards"];
  products: Product[];
}

const formatRupees = (amount: number): string => `₹${amount.toLocaleString("en-IN")}`;
const formatDay = (day: string): string => new Date(`${day}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const listNames = (names: (string | undefined)[]): string[] => [...new Set(names.map((name) => name?.trim() ?? "").filter(Boolean))].sort();

function toOffers({ coupons, giftCards }: Pick<CouponsPanelProps, "coupons" | "giftCards">): Record<Kind, Offer[]> {
  const today = new Date().toLocaleDateString("en-CA");
  const coupon = coupons.map((entry): Offer => {
    const lastDay = entry.expiryDate === NO_LIMIT ? undefined : entry.expiryDate;
    const only = [entry.productType, entry.brand].filter(Boolean).join(", ");
    return {
      key: entry.code,
      code: entry.code,
      worth: entry.type === "percentage" ? `${entry.discount}% off` : entry.type === "wallet" ? `${formatRupees(entry.discount)} to the wallet` : `${formatRupees(entry.discount)} off`,
      scope: only ? `Only ${only}` : "Every product",
      used: entry.usedCount ?? 0,
      limit: entry.usageLimit > 0 ? entry.usageLimit : undefined,
      lastDay,
      status: getOfferStatus({ isOn: entry.active, lastDay, limit: entry.usageLimit, used: entry.usedCount }, today),
      isOn: entry.active,
      draft: couponToDraft(entry),
    };
  });
  const gift = giftCards.map((card): Offer => {
    const lastDay = card.validityType === "custom" ? card.expiryDate : undefined;
    const limit = card.usageType === "custom" ? card.usageLimit : undefined;
    const isOn = card.status === "Active";
    return {
      key: card.id,
      code: card.code,
      worth: `${formatRupees(card.amount)} to the wallet`,
      scope: "Once per customer",
      used: card.usedCount,
      limit,
      lastDay,
      status: getOfferStatus({ isOn, lastDay, limit, used: card.usedCount }, today),
      isOn,
      draft: giftCardToDraft(card),
    };
  });
  return { coupon, gift };
}

export function CouponsPanel({ coupons, giftCards, products, ...actions }: CouponsPanelProps) {
  const [kind, setKind] = useState<Kind>("coupon");
  const [editing, setEditing] = useState<Offer | "new" | null>(null);
  const [deleting, setDeleting] = useState<Offer | null>(null);
  const { busy, run } = useAction();
  const offers = toOffers({ coupons, giftCards });
  const list = offers[kind];

  const save = async (draft: OfferDraft) => {
    const existing = editing === "new" ? null : editing;
    const store = () => {
      if (kind === "coupon") return existing ? actions.updateCoupon(existing.key, { ...draftToCoupon(draft), active: existing.isOn }) : actions.addCoupon(draftToCoupon(draft));
      return existing ? actions.updateWalletGiftCard(existing.key, draftToGiftCard(draft)) : actions.addWalletGiftCard(draftToGiftCard(draft));
    };
    if (await run("save", store, () => `${draft.code.trim().toUpperCase()} saved.`)) setEditing(null);
  };

  if (editing) {
    const current = editing === "new" ? null : editing;
    return (
      <OfferEditor
        key={current?.key ?? "new"}
        kind={kind}
        title={current?.code ?? (kind === "coupon" ? "New coupon" : "New gift card")}
        initial={current?.draft ?? { ...BLANK_OFFER, type: kind === "gift" ? "wallet" : "percentage" }}
        takenCodes={list.filter(({ key }) => key !== current?.key).map(({ code }) => code)}
        categories={listNames(products.map(({ category }) => category))}
        brands={listNames(products.map(({ house }) => house))}
        isSaving={busy === "save"}
        onSave={(draft) => void save(draft)}
        onClose={() => setEditing(null)}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StageTabs label="Coupons or gift cards" stages={KINDS} counts={{ coupon: offers.coupon.length, gift: offers.gift.length }} active={kind} onSelect={setKind} />
        <ActionButton variant="accent" onClick={() => setEditing("new")}>{kind === "coupon" ? "Add coupon" : "Add gift card"}</ActionButton>
      </div>

      <AdminCard className="p-0! overflow-hidden">
        {list.length === 0 && <p className="px-4 py-12 text-center text-sm text-muted-foreground">{EMPTY_TEXT[kind]}</p>}
        <ul className="divide-y divide-border-subtle">
          {list.map((offer) => (
            <li key={offer.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
              <div className="min-w-0 flex-1 basis-48">
                <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">{offer.code} <StatusChip status={offer.status} /></p>
                <p className="mt-0.5 text-sm text-muted-foreground">{offer.worth} · {offer.scope}</p>
              </div>
              <p className="text-sm tabular-nums text-muted-foreground sm:w-64 sm:text-right">
                Used {offer.used}{offer.limit ? ` of ${offer.limit}` : ""} · {offer.lastDay ? `until ${formatDay(offer.lastDay)}` : "never ends"}
              </p>
              <div className="flex">
                <button
                  type="button"
                  className={ICON_BUTTON_CLASS}
                  disabled={busy !== null}
                  aria-label={offer.isOn ? `Pause ${offer.code}` : `Turn on ${offer.code}`}
                  title={offer.isOn ? "Pause" : "Turn on"}
                  onClick={() => void run(offer.key, () => (kind === "coupon" ? actions.toggleCouponActive(offer.key) : actions.toggleWalletGiftCardStatus(offer.key)), () => `${offer.code} is ${offer.isOn ? "paused" : "on"}.`)}
                >
                  {offer.isOn ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <button type="button" className={ICON_BUTTON_CLASS} aria-label={`Edit ${offer.code}`} title="Edit" onClick={() => setEditing(offer)}><Pencil className="h-4 w-4" /></button>
                <button type="button" className={ICON_BUTTON_CLASS} aria-label={`Delete ${offer.code}`} title="Delete" onClick={() => setDeleting(offer)}><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      </AdminCard>

      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.code}?`}
          description="Shoppers can no longer use it. This cannot be undone. To stop it for a while, pause it instead."
          confirmLabel="Delete"
          isBusy={busy !== null}
          onConfirm={() => void run("delete", () => (kind === "coupon" ? actions.removeCoupon(deleting.key) : actions.deleteWalletGiftCard(deleting.key)), () => `${deleting.code} deleted.`).finally(() => setDeleting(null))}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
