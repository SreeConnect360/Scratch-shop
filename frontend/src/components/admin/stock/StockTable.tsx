import { useMemo, useState, type FormEvent } from "react";
import { useBlocker } from "@tanstack/react-router";
import { toast } from "sonner";
import { AdminCard, StatusChip } from "@/components/layout/AdminCommon";
import { saveSizeStock, type SavedStock } from "@/lib/supabase-size-stock";
import {
  editDraft, getStockLevel, getStockRow, isOnSale, parseUnits, readDraft, sortSizes,
  type StockDrafts, type StockLevel, type StockProduct,
} from "@/lib/stock-table";
import { cn } from "@/lib/utils";
import { ActionButton, SearchBox, StageTabs } from "../fulfillment/shared";

type Filter = "all" | "out" | "low";

const FILTERS: readonly { id: Filter; label: string }[] = [
  { id: "all", label: "All products" },
  { id: "out", label: "No stock" },
  { id: "low", label: "Running low" },
];
const LEVELS: Record<StockLevel, { label: string; tone: "danger" | "warn" | "success" }> = {
  out: { label: "No stock", tone: "danger" },
  low: { label: "Low", tone: "warn" },
  ok: { label: "In stock", tone: "success" },
};
const EMPTY_TEXT: Record<Filter, string> = {
  all: "There are no products yet.",
  out: "Every product has stock.",
  low: "Nothing is running low.",
};

interface StockTableProps {
  products: StockProduct[];
  lowStockLimit: number;
  initialFilter?: string;
  onSaved: (id: string, stock: SavedStock) => void;
}

export function StockTable({ products, lowStockLimit, initialFilter, onSaved }: StockTableProps) {
  const [filter, setFilter] = useState<Filter>(FILTERS.find(({ id }) => id === initialFilter)?.id ?? "all");
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<StockDrafts>({});
  const [isSaving, setIsSaving] = useState(false);

  const byFilter = useMemo(() => {
    const withLevel = (level: StockLevel) => products.filter((p) => isOnSale(p) && getStockLevel(p, lowStockLimit) === level);
    return { all: products, out: withLevel("out"), low: withLevel("low") } satisfies Record<Filter, StockProduct[]>;
  }, [products, lowStockLimit]);
  const counts = { all: byFilter.all.length, out: byFilter.out.length, low: byFilter.low.length };

  const query = search.trim().toLowerCase();
  const visible = byFilter[filter].filter((p) => [p.name, p.sku].some((text) => text?.toLowerCase().includes(query)));
  const sizes = sortSizes(visible.flatMap((p) => getStockRow(p).map(({ size }) => size)));

  const changedIds = Object.keys(drafts);
  const hasInvalid = changedIds.some((id) => readDraft(drafts[id]) === null);
  useBlocker({
    shouldBlockFn: () => changedIds.length > 0 && !window.confirm("Leave without saving your stock changes?"),
    enableBeforeUnload: changedIds.length > 0,
  });

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving || hasInvalid || changedIds.length === 0) return;
    setIsSaving(true);
    const results = await Promise.allSettled(
      changedIds.map(async (id) => {
        const product = products.find((p) => p.id === id);
        const changes = readDraft(drafts[id]);
        if (!product || !changes) throw new Error("This product is no longer in the catalogue.");
        onSaved(id, await saveSizeStock(id, changes, getStockRow(product).map(({ size }) => size)));
      }),
    );
    // What could not be saved stays in its box, so nothing has to be typed twice.
    setDrafts((current) => Object.fromEntries(Object.entries(current).filter(([id]) => results[changedIds.indexOf(id)]?.status !== "fulfilled")));
    setIsSaving(false);

    const failures = results.filter((result) => result.status === "rejected");
    const saved = results.length - failures.length;
    if (saved > 0) toast.success(`Stock saved for ${saved} ${saved === 1 ? "product" : "products"}.`);
    if (failures.length > 0) {
      const reason = failures[0].reason instanceof Error ? failures[0].reason.message : "Please try again.";
      toast.error(`${failures.length} not saved. ${reason}`, { duration: 10_000 });
    }
  };

  return (
    <form onSubmit={save} noValidate>
      <AdminCard className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-2xl">Stock</h2>
          <SearchBox label="Search product or SKU" value={search} onChange={setSearch} />
        </div>
        <StageTabs label="Stock filter" stages={FILTERS} counts={counts} active={filter} onSelect={setFilter} />
        <p className="text-sm text-muted-foreground">Type the units you have in each size. A size with 0 shows as sold out on the website.</p>

        {visible.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">{query ? "No product matches that search." : EMPTY_TEXT[filter]}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-xs text-muted-foreground">
                  <th scope="col" className="max-lg:sticky left-0 z-10 max-lg:bg-background py-3 pl-2 pr-4 text-left font-medium">Product</th>
                  {sizes.map((size) => <th key={size} scope="col" className="px-1.5 py-3 text-center font-medium">{size}</th>)}
                  <th scope="col" className="px-3 py-3 text-right font-medium">Total</th>
                  <th scope="col" className="px-3 py-3 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((product) => (
                  <StockRow
                    key={product.id}
                    product={product}
                    sizes={sizes}
                    draft={drafts[product.id]}
                    level={getStockLevel(product, lowStockLimit)}
                    disabled={isSaving}
                    onEdit={(size, text) => setDrafts((current) => editDraft(current, product, size, text))}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      {changedIds.length > 0 && (
        <div className="sticky bottom-4 z-20 mx-auto mt-4 flex w-fit max-w-full flex-wrap items-center justify-center gap-3 rounded-3xl border border-border-subtle bg-background px-5 py-3 shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-200">
          <span role="status" className="text-sm">
            {hasInvalid ? "Use whole numbers from 0 up" : `${changedIds.length} ${changedIds.length === 1 ? "product" : "products"} changed`}
          </span>
          <ActionButton variant="ghost" onClick={() => setDrafts({})} disabled={isSaving}>Discard</ActionButton>
          <ActionButton type="submit" variant="accent" isBusy={isSaving} disabled={hasInvalid}>Save stock</ActionButton>
        </div>
      )}
    </form>
  );
}

interface StockRowProps {
  product: StockProduct;
  sizes: string[];
  draft: Record<string, string> | undefined;
  level: StockLevel;
  disabled: boolean;
  onEdit: (size: string, text: string) => void;
}

function StockRow({ product, sizes, draft, level, disabled, onEdit }: StockRowProps) {
  const row = getStockRow(product);
  const textFor = (size: string, units: number) => draft?.[size] ?? String(units);
  const total = row.reduce((sum, { size, units }) => sum + (parseUnits(textFor(size, units)) ?? 0), 0);

  return (
    <tr className="border-b border-border-subtle last:border-0">
      <th scope="row" className="max-lg:sticky left-0 z-10 max-lg:bg-background py-3 pl-2 pr-4 text-left font-normal">
        <span className="flex w-32 items-center gap-3 sm:w-56">
          {product.image && <img src={product.image} alt="" loading="lazy" className="hidden h-12 w-10 shrink-0 rounded-md object-cover sm:block" />}
          <span className="min-w-0">
            <span className="line-clamp-2 text-sm font-medium text-foreground">{product.name}</span>
            {!isOnSale(product) && <span className="text-xs text-muted-foreground">Not on the website</span>}
          </span>
        </span>
      </th>
      {sizes.map((size) => {
        const saved = row.find((entry) => entry.size === size);
        if (!saved) return <td key={size} className="px-1.5 text-center text-muted-foreground/50" aria-label={`No size ${size}`}>–</td>;
        const text = textFor(size, saved.units);
        const isInvalid = parseUnits(text) === null;
        return (
          <td key={size} className="px-1.5 py-3 text-center">
            <input
              inputMode="numeric"
              aria-label={`${product.name}, size ${size}`}
              aria-invalid={isInvalid}
              value={text}
              disabled={disabled}
              onFocus={(event) => event.target.select()}
              onChange={(event) => onEdit(size, event.target.value)}
              className={cn(
                "h-11 w-16 rounded-lg border bg-surface text-center text-sm tabular-nums text-foreground outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/30 disabled:opacity-60",
                isInvalid ? "border-rose-500" : draft?.[size] !== undefined ? "border-accent bg-accent/10" : "border-foreground/15",
              )}
            />
          </td>
        );
      })}
      <td className="px-3 text-right tabular-nums">{total}</td>
      <td className="whitespace-nowrap px-3"><StatusChip status={LEVELS[level].label} tone={LEVELS[level].tone} /></td>
    </tr>
  );
}
