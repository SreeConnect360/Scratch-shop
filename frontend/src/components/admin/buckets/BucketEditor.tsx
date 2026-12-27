import { useState } from "react";
import { useBlocker } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AdminCard } from "@/components/layout/AdminCommon";
import type { Product } from "@/lib/data";
import type { Bucket } from "@/lib/supabase-buckets";
import { cn } from "@/lib/utils";
import { AdminField, FIELD_CLASS } from "../AdminField";
import { ActionButton } from "../fulfillment/shared";
import { ProductPicker } from "../ProductPicker";

export interface BucketDraft {
  name: string;
  productIds: string[];
  starProductId: string;
  thumbnail: string;
}

interface BucketEditorProps {
  bucket: Bucket | null;
  products: Product[];
  isSaving: boolean;
  onSave: (draft: BucketDraft) => void;
  onClose: () => void;
}

export function BucketEditor({ bucket, products, isSaving, onSave, onClose }: BucketEditorProps) {
  const [draft, setDraft] = useState<BucketDraft>({
    name: bucket?.name ?? "",
    productIds: bucket?.productIds ?? [],
    starProductId: bucket?.starProductId ?? "",
    thumbnail: bucket?.thumbnail ?? "",
  });
  const [isChanged, setIsChanged] = useState(false);
  const [showProblems, setShowProblems] = useState(false);
  const chosen = draft.productIds.flatMap((id) => products.find((product) => product.id === id) ?? []);
  const cover = draft.thumbnail || chosen.find(({ id }) => id === draft.starProductId)?.image || chosen[0]?.image;
  const nameError = showProblems && !draft.name.trim() ? "Enter a name." : undefined;
  const productsError = showProblems && chosen.length === 0 ? "Pick at least one product." : undefined;

  useBlocker({
    shouldBlockFn: () => isChanged && !isSaving && !window.confirm("Leave without saving this bucket?"),
    enableBeforeUnload: isChanged,
  });

  const update = (patch: Partial<BucketDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setIsChanged(true);
  };

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        setShowProblems(true);
        if (draft.name.trim() && chosen.length > 0) onSave({ ...draft, name: draft.name.trim(), productIds: chosen.map(({ id }) => id) });
      }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => (!isChanged || window.confirm("Leave without saving this bucket?")) && onClose()} className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> All buckets
        </button>
        <h2 className="min-w-0 flex-1 truncate font-serif text-xl text-foreground">{bucket ? bucket.name : "New bucket"}</h2>
        <ActionButton type="submit" variant="accent" isBusy={isSaving}>{isSaving ? "Saving…" : "Save bucket"}</ActionButton>
      </div>

      <AdminCard className="space-y-6">
        <AdminField label="Name" hint="Shoppers see this as the collection's name." error={nameError}>
          <input className={FIELD_CLASS} value={draft.name} aria-invalid={Boolean(nameError)} onChange={(event) => update({ name: event.target.value })} />
        </AdminField>
        <div>
          <h3 className="mb-1 text-sm font-medium text-foreground">Products</h3>
          {productsError && <p role="alert" className="mb-2 text-xs text-rose-500">{productsError}</p>}
          <ProductPicker
            products={products}
            selectedIds={draft.productIds}
            emptyText="Pick products from the list to add them."
            onChange={(productIds) => update({ productIds, starProductId: productIds.includes(draft.starProductId) ? draft.starProductId : "" })}
          />
        </div>
      </AdminCard>

      {chosen.length > 0 && (
        <AdminCard className="space-y-4">
          <div>
            <h3 className="font-serif text-lg text-foreground">Cover</h3>
            <p className="text-sm text-muted-foreground">Choose the product whose photo represents this bucket.</p>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {chosen.map((product) => {
              const isCover = cover === product.image;
              return (
                <button key={product.id} type="button" aria-pressed={isCover} aria-label={`Use ${product.name} as the cover`} onClick={() => update({ starProductId: product.id, thumbnail: "" })} className={cn("w-24 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2", isCover ? "border-accent" : "border-transparent")}>
                  <img src={product.image} alt="" loading="lazy" className="aspect-[3/4] w-full object-cover" />
                </button>
              );
            })}
          </div>
          <AdminField label="Or use another photo" hint="An image link. Leave empty to use the product photo.">
            <input type="url" className={FIELD_CLASS} placeholder="https://" value={draft.thumbnail} onChange={(event) => update({ thumbnail: event.target.value.trim() })} />
          </AdminField>
        </AdminCard>
      )}
    </form>
  );
}
