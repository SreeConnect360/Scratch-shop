import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import { AdminCard, StatusChip } from "@/components/layout/AdminCommon";
import type { Product } from "@/lib/data";
import { moveItem } from "@/lib/product-draft";
import type { Bucket } from "@/lib/supabase-buckets";
import { ICON_BUTTON_CLASS } from "../AdminField";
import { ConfirmDialog } from "../ConfirmDialog";
import { ActionButton, useAction } from "../fulfillment/shared";
import { BucketEditor, type BucketDraft } from "./BucketEditor";

interface BucketsPanelProps {
  buckets: Bucket[];
  products: Product[];
  /** Reads the saved buckets again. */
  reload: () => Promise<void>;
  createBucket: (name: string, productIds: string[], starProductId?: string, thumbnail?: string) => Promise<void>;
  updateBucket: (id: string, patch: Partial<Bucket>) => Promise<void>;
  deleteBucket: (id: string) => Promise<void>;
  reorderBuckets: (buckets: Bucket[]) => Promise<void>;
}

export function BucketsPanel({ buckets, products, reload, createBucket, updateBucket, deleteBucket, reorderBuckets }: BucketsPanelProps) {
  // The browser's copy can be old, and saving one bucket from it would undo newer changes.
  const [isLoaded, setIsLoaded] = useState(false);
  const [editing, setEditing] = useState<Bucket | "new" | null>(null);
  const [deleting, setDeleting] = useState<Bucket | null>(null);
  const { busy, run } = useAction();

  useEffect(() => {
    let isCurrent = true;
    void reload().finally(() => isCurrent && setIsLoaded(true));
    return () => { isCurrent = false; };
  }, [reload]);

  const handleSave = async (draft: BucketDraft) => {
    const isSaved = await run(
      "save",
      () => (editing && editing !== "new"
        ? updateBucket(editing.id, draft)
        : createBucket(draft.name, draft.productIds, draft.starProductId, draft.thumbnail)),
      () => `"${draft.name}" saved.`,
    );
    if (isSaved) setEditing(null);
  };

  if (!isLoaded) return <AdminCard><p role="status" className="text-center text-sm text-muted-foreground">Loading your buckets…</p></AdminCard>;
  if (editing) {
    return <BucketEditor bucket={editing === "new" ? null : editing} products={products} isSaving={busy === "save"} onSave={(draft) => void handleSave(draft)} onClose={() => setEditing(null)} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-muted-foreground">Each bucket is a collection in the shop. They appear there in this order.</p>
        <ActionButton variant="accent" onClick={() => setEditing("new")}>Add bucket</ActionButton>
      </div>

      <AdminCard className="p-0! overflow-hidden">
        {buckets.length === 0 && <p className="px-4 py-12 text-center text-sm text-muted-foreground">There are no buckets yet. Add one to group products into a collection.</p>}
        <ol className="divide-y divide-border-subtle">
          {buckets.map((bucket, index) => {
            const contents = bucket.productIds.flatMap((id) => products.find((product) => product.id === id) ?? []);
            const cover = bucket.thumbnail || contents.find(({ id }) => id === bucket.starProductId)?.image || contents[0]?.image;
            return (
              <li key={bucket.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <button type="button" onClick={() => setEditing(bucket)} className="flex min-w-0 flex-1 basis-60 cursor-pointer items-center gap-4 text-left">
                  {cover ? <img src={cover} alt="" width={60} height={80} className="h-20 w-15 shrink-0 rounded-md object-cover" /> : <span className="h-20 w-15 shrink-0 rounded-md bg-surface-3" />}
                  <span className="min-w-0">
                    <span className="block truncate font-serif text-lg text-foreground">{bucket.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {contents.length} {contents.length === 1 ? "product" : "products"}{contents.length > 0 && `: ${contents.slice(0, 3).map(({ name }) => name).join(", ")}`}
                    </span>
                  </span>
                </button>
                {bucket.hidden && <StatusChip status="Hidden" />}
                <div className="ml-auto flex">
                  <button type="button" className={ICON_BUTTON_CLASS} disabled={index === 0 || busy !== null} aria-label={`Move ${bucket.name} up`} onClick={() => void run("order", () => reorderBuckets(moveItem(buckets, index, index - 1)), () => "Order saved.")}><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" className={ICON_BUTTON_CLASS} disabled={index === buckets.length - 1 || busy !== null} aria-label={`Move ${bucket.name} down`} onClick={() => void run("order", () => reorderBuckets(moveItem(buckets, index, index + 1)), () => "Order saved.")}><ArrowDown className="h-4 w-4" /></button>
                  <button
                    type="button"
                    className={ICON_BUTTON_CLASS}
                    disabled={busy !== null}
                    title={bucket.hidden ? "Show in the shop" : "Hide from the shop"}
                    aria-label={bucket.hidden ? `Show ${bucket.name} in the shop` : `Hide ${bucket.name} from the shop`}
                    onClick={() => void run("visibility", () => updateBucket(bucket.id, { hidden: !bucket.hidden }), () => `"${bucket.name}" is now ${bucket.hidden ? "in" : "hidden from"} the shop.`)}
                  >
                    {bucket.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  <button type="button" className={ICON_BUTTON_CLASS} aria-label={`Edit ${bucket.name}`} title="Edit" onClick={() => setEditing(bucket)}><Pencil className="h-4 w-4" /></button>
                  <button type="button" className={ICON_BUTTON_CLASS} aria-label={`Delete ${bucket.name}`} title="Delete" onClick={() => setDeleting(bucket)}><Trash2 className="h-4 w-4" /></button>
                </div>
              </li>
            );
          })}
        </ol>
      </AdminCard>

      {deleting && (
        <ConfirmDialog
          title={`Delete "${deleting.name}"?`}
          description="The collection disappears from the shop. Its products stay in your catalogue."
          confirmLabel="Delete"
          isBusy={busy === "delete"}
          onConfirm={() => void run("delete", () => deleteBucket(deleting.id), () => `"${deleting.name}" deleted.`).finally(() => setDeleting(null))}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
