import { useState } from "react";
import { X } from "lucide-react";
import type { SizeDraft } from "@/lib/product-draft";
import { sortSizes } from "@/lib/stock-table";
import { FIELD_CLASS, ICON_BUTTON_CLASS } from "../AdminField";
import { ActionButton } from "../fulfillment/shared";

const QUICK_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "Free size"];

interface SizeFieldsProps {
  sizes: SizeDraft[];
  error?: string;
  onChange: (sizes: SizeDraft[]) => void;
}

export function SizeFields({ sizes, error, onChange }: SizeFieldsProps) {
  const [custom, setCustom] = useState("");
  const names = sizes.map(({ size }) => size.toUpperCase());

  const add = (size: string) => {
    if (!size || names.includes(size.toUpperCase())) return;
    const next = [...sizes, { size, units: "" }];
    onChange(sortSizes(next.map((entry) => entry.size)).flatMap((name) => next.find((entry) => entry.size === name) ?? []));
  };

  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {sizes.map(({ size, units }) => (
          <li key={size} className="flex items-center gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-3">
              <span className="w-20 shrink-0 truncate text-sm font-medium text-foreground">{size}</span>
              <input
                inputMode="numeric"
                className={`${FIELD_CLASS} min-w-0 flex-1 tabular-nums`}
                value={units}
                placeholder="0"
                aria-label={`Units of size ${size}`}
                onChange={(event) => onChange(sizes.map((entry) => (entry.size === size ? { size, units: event.target.value } : entry)))}
              />
              <span className="text-sm text-muted-foreground">units</span>
            </label>
            <button type="button" className={ICON_BUTTON_CLASS} aria-label={`Remove size ${size}`} onClick={() => onChange(sizes.filter((entry) => entry.size !== size))}>
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Add size</span>
        {QUICK_SIZES.filter((size) => !names.includes(size.toUpperCase())).map((size) => (
          <button key={size} type="button" onClick={() => add(size)} className="min-h-10 cursor-pointer rounded-full border border-foreground/20 px-4 text-sm text-foreground transition-colors hover:border-accent hover:text-accent">
            {size}
          </button>
        ))}
        <input
          className={`${FIELD_CLASS} w-28!`}
          value={custom}
          placeholder="Other, e.g. 32"
          aria-label="Another size"
          onChange={(event) => setCustom(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            add(custom.trim());
            setCustom("");
          }}
        />
        <ActionButton disabled={!custom.trim()} onClick={() => { add(custom.trim()); setCustom(""); }}>Add</ActionButton>
      </div>
    </div>
  );
}
