import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import type { Product } from "@/lib/data";
import { isPublished, matchesSearch, moveItem } from "@/lib/product-draft";
import { ICON_BUTTON_CLASS } from "./AdminField";
import { SearchBox } from "./fulfillment/shared";

interface ProductPickerProps {
  products: Product[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  /** Said when nothing is picked, for example what the shop shows instead. */
  emptyText?: string;
}

function ProductLabel({ product }: { product: Product }) {
  return (
    <>
      <img src={product.image} alt="" width={36} height={48} loading="lazy" className="h-12 w-9 shrink-0 rounded object-cover" />
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm text-foreground">{product.name}</span>
        <span className="block text-xs text-muted-foreground">{product.price}{!isPublished(product) && " · Hidden from the shop"}</span>
      </span>
    </>
  );
}

/** Chosen products in the order the shop shows them, with the rest of the catalogue below to add from. */
export function ProductPicker({ products, selectedIds, onChange, emptyText = "Nothing picked yet." }: ProductPickerProps) {
  const [search, setSearch] = useState("");
  const chosen = selectedIds.flatMap((id) => products.find((product) => product.id === id) ?? []);
  const available = products.filter((product) => !selectedIds.includes(product.id) && matchesSearch(product, search));

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section aria-label="Chosen products">
        <h5 className="mb-2 text-sm font-medium text-foreground">Chosen <span className="tabular-nums text-muted-foreground">{chosen.length}</span></h5>
        {chosen.length === 0 && <p className="rounded-lg border border-dashed border-foreground/15 p-4 text-sm text-muted-foreground">{emptyText}</p>}
        <ol className="max-h-96 divide-y divide-border-subtle overflow-y-auto">
          {chosen.map((product, index) => (
            <li key={product.id} className="flex items-center gap-3 py-1.5">
              <ProductLabel product={product} />
              <button type="button" className={ICON_BUTTON_CLASS} disabled={index === 0} aria-label={`Move ${product.name} up`} onClick={() => onChange(moveItem(chosen.map(({ id }) => id), index, index - 1))}>
                <ArrowUp className="h-4 w-4" />
              </button>
              <button type="button" className={ICON_BUTTON_CLASS} disabled={index === chosen.length - 1} aria-label={`Move ${product.name} down`} onClick={() => onChange(moveItem(chosen.map(({ id }) => id), index, index + 1))}>
                <ArrowDown className="h-4 w-4" />
              </button>
              <button type="button" className={ICON_BUTTON_CLASS} aria-label={`Remove ${product.name}`} onClick={() => onChange(selectedIds.filter((id) => id !== product.id))}>
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section aria-label="Add products" className="min-w-0">
        <SearchBox label="Search products to add" value={search} onChange={setSearch} />
        <ul className="mt-2 max-h-96 divide-y divide-border-subtle overflow-y-auto">
          {available.map((product) => (
            <li key={product.id}>
              <button type="button" onClick={() => onChange([...selectedIds, product.id])} aria-label={`Add ${product.name}`} className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-1 py-1.5 transition-colors hover:bg-foreground/5">
                <ProductLabel product={product} />
                <Plus className="h-4 w-4 shrink-0 text-accent" />
              </button>
            </li>
          ))}
          {available.length === 0 && <li className="py-4 text-sm text-muted-foreground">No other products match.</li>}
        </ul>
      </section>
    </div>
  );
}
