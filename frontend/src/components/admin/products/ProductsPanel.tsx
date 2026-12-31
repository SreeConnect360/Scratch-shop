import { useMemo, useRef, useState } from "react";
import { Eye, EyeOff, Pencil, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import { AdminCard, StatusChip } from "@/components/layout/AdminCommon";
import type { Product } from "@/lib/data";
import {
  createBlankDraft, dropUneditedStock, finalizeDraft, isPublished, matchesSearch, parseMoney, toDraft, type ProductDraft,
} from "@/lib/product-draft";
import { downloadProductTemplate, readProductFile } from "@/lib/product-import";
import { getStockRow } from "@/lib/stock-table";
import { FIELD_CLASS, ICON_BUTTON_CLASS } from "../AdminField";
import { ConfirmDialog } from "../ConfirmDialog";
import { ActionButton, SearchBox, StageTabs, useAction } from "../fulfillment/shared";
import { formatRupees } from "@/lib/product-pricing";
import { placesLeft, type QuickOffer } from "@/lib/quick-offer";
import { ProductEditor } from "./ProductEditor";
import { QuickOfferDialog } from "./QuickOfferDialog";

type Filter = "all" | "live" | "hidden";
type Sort = "newest" | "name" | "price-low" | "price-high";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "live", label: "In the shop" },
  { id: "hidden", label: "Hidden" },
] as const satisfies readonly { id: Filter; label: string }[];

const getCreated = (product: Product) => new Date((product as { createdAt?: string }).createdAt ?? 0).getTime() || 0;
const COMPARE: Record<Sort, (a: Product, b: Product) => number> = {
  newest: (a, b) => getCreated(b) - getCreated(a),
  name: (a, b) => a.name.localeCompare(b.name),
  "price-low": (a, b) => parseMoney(a.price) - parseMoney(b.price),
  "price-high": (a, b) => parseMoney(b.price) - parseMoney(a.price),
};

interface ProductsPanelProps {
  products: Product[];
  createProduct: (product: Omit<Product, "id">) => Promise<void>;
  updateProduct: (id: string, patch: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  setOffer: (productId: string, offer: QuickOffer | undefined) => void;
}

export function ProductsPanel({ products, createProduct, updateProduct, deleteProduct, setOffer }: ProductsPanelProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<ProductDraft[] | null>(null);
  const [deletingIds, setDeletingIds] = useState<string[] | null>(null);
  const [offeringId, setOfferingId] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();

  const categories = useMemo(() => [...new Set(products.map(({ category }) => category?.trim()).filter(Boolean))].sort(), [products]);
  const byFilter = useMemo(() => ({
    all: products,
    live: products.filter(isPublished),
    hidden: products.filter((product) => !isPublished(product)),
  }), [products]);
  const visible = byFilter[filter].filter((product) => matchesSearch(product, search)).sort(COMPARE[sort]);
  const checked = visible.filter(({ id }) => checkedIds.includes(id));
  const offering = products.find(({ id }) => id === offeringId);
  const deleting = products.filter(({ id }) => deletingIds?.includes(id));

  const setVisibility = (targets: Product[], isLive: boolean) =>
    run(`visibility-${targets.map(({ id }) => id).join()}`, async () => {
      for (const { id } of targets) {
        await updateProduct(id, { status: isLive ? "PUBLISHED" : "UNPUBLISHED", visibility: isLive ? "VISIBLE" : "HIDDEN" });
      }
      setCheckedIds([]);
    }, () => `${targets.length === 1 ? `"${targets[0].name}" is` : `${targets.length} products are`} now ${isLive ? "in the shop" : "hidden from the shop"}.`);

  const handleDelete = () =>
    run("delete", async () => {
      for (const { id } of deleting) await deleteProduct(id);
    }, () => (deleting.length === 1 ? `"${deleting[0].name}" deleted.` : `${deleting.length} products deleted.`))
      .finally(() => {
        setDeletingIds(null);
        setCheckedIds([]);
      });

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      setDrafts(await readProductFile(file, categories));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That file could not be read. Use an Excel or CSV file.");
    }
  };

  const handleSave = (draft: ProductDraft, isLive: boolean) => {
    const product = finalizeDraft(draft, isLive);
    return draft.source ? updateProduct(draft.source.id, dropUneditedStock(draft, product)) : createProduct(product);
  };

  if (drafts) {
    return <ProductEditor initialDrafts={drafts} categories={categories} onSave={handleSave} onClose={() => setDrafts(null)} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox label="Search by name, category, colour or SKU" value={search} onChange={setSearch} />
        <select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value as Sort)} className={`${FIELD_CLASS} w-auto!`}>
          <option value="newest">Newest first</option>
          <option value="name">Name A to Z</option>
          <option value="price-low">Price, low to high</option>
          <option value="price-high">Price, high to low</option>
        </select>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <ActionButton variant="ghost" onClick={() => void downloadProductTemplate()}>Excel template</ActionButton>
          <ActionButton onClick={() => fileInput.current?.click()}>Import Excel</ActionButton>
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,.xls,.csv"
            hidden
            onChange={(event) => {
              void handleImport(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <ActionButton variant="accent" onClick={() => setDrafts([createBlankDraft()])}>Add product</ActionButton>
        </div>
      </div>

      <StageTabs
        label="Filter products"
        stages={FILTERS}
        counts={{ all: byFilter.all.length, live: byFilter.live.length, hidden: byFilter.hidden.length }}
        active={filter}
        onSelect={(id) => { setFilter(id); setCheckedIds([]); }}
      />

      {checked.length > 0 && (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-accent/40 bg-accent/5 px-4 py-2">
          <span className="mr-auto text-sm text-foreground">{checked.length} selected</span>
          <ActionButton isBusy={busy?.startsWith("visibility")} onClick={() => void setVisibility(checked, true)}>Show in shop</ActionButton>
          <ActionButton isBusy={busy?.startsWith("visibility")} onClick={() => void setVisibility(checked, false)}>Hide</ActionButton>
          <ActionButton variant="danger" onClick={() => setDeletingIds(checked.map(({ id }) => id))}>Delete</ActionButton>
        </div>
      )}

      <AdminCard className="p-0! overflow-hidden">
        <div className="flex items-center gap-4 border-b border-border-subtle px-4 py-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            aria-label="Select every product in this list"
            className="h-5 w-5 accent-accent"
            checked={visible.length > 0 && checked.length === visible.length}
            onChange={(event) => setCheckedIds(event.target.checked ? visible.map(({ id }) => id) : [])}
          />
          <span className="tabular-nums">{visible.length} {visible.length === 1 ? "product" : "products"}</span>
        </div>
        {visible.length === 0 && <p className="px-4 py-12 text-center text-sm text-muted-foreground">No products match. Clear the search or choose another tab.</p>}
        <ul className="divide-y divide-border-subtle">
          {visible.map((product) => {
            const isLive = isPublished(product);
            const units = getStockRow(product).reduce((sum, entry) => sum + entry.units, 0);
            return (
              <li key={product.id} className="flex items-center gap-4 px-4 py-3">
                <input
                  type="checkbox"
                  aria-label={`Select ${product.name}`}
                  className="h-5 w-5 shrink-0 accent-accent"
                  checked={checkedIds.includes(product.id)}
                  onChange={(event) => setCheckedIds(event.target.checked ? [...checkedIds, product.id] : checkedIds.filter((id) => id !== product.id))}
                />
                <button type="button" onClick={() => setDrafts([toDraft(product)])} className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 text-left sm:max-w-80">
                  <img src={product.image} alt="" width={48} height={64} loading="lazy" className="h-16 w-12 shrink-0 rounded-md object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{product.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{[product.category, product.gender].filter(Boolean).join(" · ")}</span>
                    <span className="mt-1 block text-xs tabular-nums text-foreground sm:hidden">{product.price} · {units > 0 ? `${units} units` : "No stock"}</span>
                  </span>
                </button>
                <OfferButton product={product} onClick={() => setOfferingId(product.id)} />
                <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => setDrafts([toDraft(product)])} className="ml-auto hidden shrink-0 cursor-pointer items-center gap-4 sm:flex">
                  <span className="w-28 text-right text-sm tabular-nums text-foreground">
                    {product.price}
                    {parseMoney(product.originalPrice) > parseMoney(product.price) && <s className="block text-xs text-muted-foreground">{product.originalPrice}</s>}
                  </span>
                  <span className={`w-24 text-right text-sm tabular-nums ${units > 0 ? "text-muted-foreground" : "text-rose-500"}`}>{units > 0 ? `${units} units` : "No stock"}</span>
                </button>
                <span className="hidden w-24 text-center md:block"><StatusChip status={isLive ? "In shop" : "Hidden"} tone={isLive ? "success" : "neutral"} /></span>
                <div className="flex shrink-0">
                  <button type="button" className={ICON_BUTTON_CLASS} disabled={busy !== null} aria-label={isLive ? `Hide ${product.name} from the shop` : `Show ${product.name} in the shop`} title={isLive ? "Hide from the shop" : "Show in the shop"} onClick={() => void setVisibility([product], !isLive)}>
                    {isLive ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </button>
                  <button type="button" className={`${ICON_BUTTON_CLASS} max-sm:hidden`} aria-label={`Edit ${product.name}`} title="Edit" onClick={() => setDrafts([toDraft(product)])}><Pencil className="h-4 w-4" /></button>
                  <button type="button" className={ICON_BUTTON_CLASS} aria-label={`Delete ${product.name}`} title="Delete" onClick={() => setDeletingIds([product.id])}><Trash2 className="h-4 w-4" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      </AdminCard>

      {offering && <QuickOfferDialog key={offering.id} product={offering} onSaved={(offer) => setOffer(offering.id, offer)} onClose={() => setOfferingId(null)} />}

      {deleting.length > 0 && (
        <ConfirmDialog
          title={deleting.length === 1 ? `Delete "${deleting[0].name}"?` : `Delete ${deleting.length} products?`}
          description="This cannot be undone. To take a product off sale and keep it, hide it instead."
          confirmLabel="Delete"
          isBusy={busy === "delete"}
          onConfirm={() => void handleDelete()}
          onCancel={() => setDeletingIds(null)}
        />
      )}
    </div>
  );
}

function OfferButton({ product, onClick }: { product: Product; onClick: () => void }) {
  const { offer } = product;
  const left = offer ? placesLeft(offer) : 0;
  const isRunning = offer !== undefined && left > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={isRunning ? `Quick offer on ${product.name}: ${formatRupees(offer.price)}, ${left} customers left` : `Quick offer on ${product.name}`}
      className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${isRunning ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "border-foreground/15 text-muted-foreground hover:border-accent hover:text-foreground"}`}
    >
      <Zap className="h-3.5 w-3.5" aria-hidden="true" />
      {isRunning ? <span className="tabular-nums">{formatRupees(offer.price)} · {left} left</span> : <span className="max-sm:sr-only">Quick offer</span>}
    </button>
  );
}
