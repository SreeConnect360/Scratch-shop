import { useState, type ReactNode } from "react";
import { PRIMARY, SECONDARY } from "@/components/account/styles";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { getProductPricing } from "@/lib/product-pricing";
import { SORT_OPTIONS, type SortId } from "@/lib/product-sort";
import { countChoices, listColors, listSizes, NO_CHOICES, type ShopChoices } from "@/lib/shop-search";
import { isSoldOut } from "@/lib/size-stock";
import { cn } from "@/lib/utils";
import { PriceRange } from "./PriceRange";

const SHOWN_FIRST = 5;

interface FilterPanelProps {
  /** The pieces before these filters, which decide what can be chosen. */
  products: any[];
  /** How many are left with the filters. */
  count: number;
  choices: ShopChoices;
  sort: SortId;
  onChange: (choices: ShopChoices) => void;
  onSort: (sort: SortId) => void;
  onClose: () => void;
}

const toggle = (list: string[], entry: string) => (list.includes(entry) ? list.filter((other) => other !== entry) : [...list, entry]);

/** Order, sizes, colours and price. Every tap changes the page behind it at once. */
export function FilterPanel({ products, count, choices, sort, onChange, onSort, onClose }: FilterPanelProps) {
  const { tops, bottoms } = listSizes(products);
  const colors = listColors(products);
  const prices = products.map((product) => getProductPricing(product).priceValue).filter((price) => price > 0);
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  const hasSizes = tops.length + bottoms.length > 1;

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="flex max-h-[88dvh] w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl border-foreground/15 p-0 sm:max-w-lg sm:rounded-2xl">
        <div className="border-b border-foreground/10 px-5 py-4 pr-12">
          <DialogTitle className="font-serif text-xl">Sort and filter</DialogTitle>
          <DialogDescription className="sr-only">Choices change the list at once.</DialogDescription>
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5">
          <Group title="Order">
            {SORT_OPTIONS.map(({ id, label }) => <Choice key={id} isOn={sort === id} onClick={() => onSort(id)}>{label}</Choice>)}
          </Group>
          {hasSizes && tops.length > 0 && <Folded title={bottoms.length > 0 ? "Tops and dresses" : "Size"} entries={tops} chosen={choices.sizes} onToggle={(size) => onChange({ ...choices, sizes: toggle(choices.sizes, size) })} />}
          {hasSizes && bottoms.length > 0 && <Folded title="Pants and jeans" entries={bottoms} chosen={choices.sizes} onToggle={(size) => onChange({ ...choices, sizes: toggle(choices.sizes, size) })} />}
          {colors.length > 1 && <Folded title="Colour" entries={colors} chosen={choices.colors} isCapital onToggle={(color) => onChange({ ...choices, colors: toggle(choices.colors, color) })} />}
          {highest > lowest && (
            <section>
              <h3 className="mb-1 text-sm font-semibold text-foreground">Price</h3>
              <PriceRange lowest={lowest} highest={highest} min={choices.minPrice} max={choices.maxPrice} onChange={(minPrice, maxPrice) => onChange({ ...choices, minPrice, maxPrice })} />
            </section>
          )}
          {products.some(isSoldOut) && (
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 text-sm font-semibold text-foreground">
              In stock only
              <input type="checkbox" checked={choices.isInStockOnly} onChange={(event) => onChange({ ...choices, isInStockOnly: event.target.checked })} className="h-5 w-5 accent-accent" />
            </label>
          )}
        </div>
        <div className="flex gap-3 border-t border-foreground/10 px-5 py-4">
          <button type="button" disabled={countChoices(choices) === 0 && sort === "featured"} onClick={() => { onChange(NO_CHOICES); onSort("featured"); }} className={SECONDARY}>Clear</button>
          <button type="button" aria-live="polite" onClick={onClose} className={cn(PRIMARY, "flex-1 tabular-nums")}>{count === 0 ? "Nothing matches" : `Show ${count} ${count === 1 ? "piece" : "pieces"}`}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 text-sm font-semibold text-foreground">{title}</h3>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

function Choice({ isOn, onClick, children }: { isOn: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={isOn} onClick={onClick} className={cn("min-h-11 min-w-12 cursor-pointer rounded-full border px-4 text-sm transition-colors", isOn ? "border-accent bg-accent font-semibold text-black" : "border-foreground/20 text-foreground hover:border-accent")}>
      {children}
    </button>
  );
}

interface FoldedProps {
  title: string;
  entries: string[];
  chosen: string[];
  isCapital?: boolean;
  onToggle: (entry: string) => void;
}

/** The first few, and the rest when they are asked for. A chosen one never hides. */
function Folded({ title, entries, chosen, isCapital = false, onToggle }: FoldedProps) {
  const [isOpen, setIsOpen] = useState(false);
  const shown = isOpen ? entries : entries.filter((entry, index) => index < SHOWN_FIRST || chosen.includes(entry));
  return (
    <Group title={title}>
      {shown.map((entry) => <Choice key={entry} isOn={chosen.includes(entry)} onClick={() => onToggle(entry)}>{isCapital ? entry.charAt(0).toUpperCase() + entry.slice(1) : entry}</Choice>)}
      {entries.length > SHOWN_FIRST && (
        <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="min-h-11 cursor-pointer px-3 text-sm font-semibold text-accent underline-offset-4 hover:underline">
          {isOpen ? "Show less" : "Show more"}
        </button>
      )}
    </Group>
  );
}
