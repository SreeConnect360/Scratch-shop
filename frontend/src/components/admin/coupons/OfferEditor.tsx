import { useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { AdminCard } from "@/components/layout/AdminCommon";
import { getOfferProblems, type OfferDraft, type OfferProblems } from "@/lib/offer-draft";
import { AdminField, FIELD_CLASS } from "../AdminField";
import { ActionButton } from "../fulfillment/shared";

const VALUE_LABELS: Record<OfferDraft["type"], string> = {
  percentage: "Discount (%)",
  fixed: "Discount (₹)",
  wallet: "Amount added to the wallet (₹)",
};

interface OfferEditorProps {
  kind: "coupon" | "gift";
  title: string;
  initial: OfferDraft;
  takenCodes: readonly string[];
  categories: readonly string[];
  brands: readonly string[];
  isSaving: boolean;
  onSave: (draft: OfferDraft) => void;
  onClose: () => void;
}

export function OfferEditor({ kind, title, initial, takenCodes, categories, brands, isSaving, onSave, onClose }: OfferEditorProps) {
  const [draft, setDraft] = useState(initial);
  const [problems, setProblems] = useState<OfferProblems>({});
  const update = (patch: Partial<OfferDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const isCoupon = kind === "coupon";

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found = getOfferProblems(draft, takenCodes);
    setProblems(found);
    if (Object.keys(found).length === 0) onSave(draft);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onClose} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />{isCoupon ? "All coupons" : "All gift cards"}
          </button>
          <h2 className="font-serif text-xl text-foreground">{title}</h2>
        </div>
        <ActionButton type="submit" variant="accent" isBusy={isSaving}>{isCoupon ? "Save coupon" : "Save gift card"}</ActionButton>
      </div>

      <AdminCard className="grid gap-5 sm:grid-cols-2">
        <AdminField label="Code" hint="What the shopper types." error={problems.code}>
          <input className={`${FIELD_CLASS} uppercase`} value={draft.code} aria-invalid={Boolean(problems.code)} onChange={(event) => update({ code: event.target.value })} />
        </AdminField>
        {isCoupon && (
          <AdminField label="What the shopper gets">
            <select className={FIELD_CLASS} value={draft.type} onChange={(event) => update({ type: event.target.value as OfferDraft["type"] })}>
              <option value="percentage">A percentage off</option>
              <option value="fixed">Rupees off</option>
              <option value="wallet">Money in their wallet after delivery</option>
            </select>
          </AdminField>
        )}
        <AdminField label={VALUE_LABELS[draft.type]} error={problems.value}>
          <input inputMode="decimal" className={`${FIELD_CLASS} tabular-nums`} value={draft.value} aria-invalid={Boolean(problems.value)} onChange={(event) => update({ value: event.target.value })} />
        </AdminField>
        <AdminField label="How many times it can be used" hint="Leave empty for no limit." error={problems.limit}>
          <input inputMode="numeric" className={`${FIELD_CLASS} tabular-nums`} value={draft.limit} aria-invalid={Boolean(problems.limit)} onChange={(event) => update({ limit: event.target.value })} />
        </AdminField>
        <AdminField label="Last day" hint="Leave empty if it never ends.">
          <input type="date" className={FIELD_CLASS} value={draft.lastDay} onChange={(event) => update({ lastDay: event.target.value })} />
        </AdminField>
        {isCoupon && (
          <>
            <AdminField label="Only for a category" hint="Leave empty for every category.">
              <input list="offer-categories" className={FIELD_CLASS} value={draft.category} onChange={(event) => update({ category: event.target.value })} />
            </AdminField>
            <AdminField label="Only for a brand" hint="Leave empty for every brand.">
              <input list="offer-brands" className={FIELD_CLASS} value={draft.brand} onChange={(event) => update({ brand: event.target.value })} />
            </AdminField>
            <datalist id="offer-categories">{categories.map((name) => <option key={name} value={name} />)}</datalist>
            <datalist id="offer-brands">{brands.map((name) => <option key={name} value={name} />)}</datalist>
          </>
        )}
      </AdminCard>
    </form>
  );
}
