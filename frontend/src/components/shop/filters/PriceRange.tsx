import * as Slider from "@radix-ui/react-slider";
import { useEffect, useState } from "react";
import { FIELD } from "@/components/account/styles";
import { formatRupees } from "@/lib/product-pricing";

interface PriceRangeProps {
  /** The cheapest and the dearest piece in the list. */
  lowest: number;
  highest: number;
  min: number | null;
  max: number | null;
  /** Null at either end of the scale, so the filter counts only when it takes something away. */
  onChange: (min: number | null, max: number | null) => void;
}

const STEP = 50;

/** Two handles on one bar, and a box for each when typing is easier. */
export function PriceRange({ lowest, highest, min, max, onChange }: PriceRangeProps) {
  const from = min ?? lowest;
  const to = max ?? highest;
  const [typed, setTyped] = useState<{ from: string; to: string }>({ from: String(from), to: String(to) });
  useEffect(() => setTyped({ from: String(from), to: String(to) }), [from, to]);

  const set = (nextFrom: number, nextTo: number) => {
    const low = Math.max(lowest, Math.min(nextFrom, nextTo));
    const high = Math.min(highest, Math.max(nextFrom, nextTo));
    onChange(low <= lowest ? null : low, high >= highest ? null : high);
  };
  const commit = () => set(Number(typed.from) || lowest, Number(typed.to) || highest);

  const box = (key: "from" | "to", label: string) => (
    <label className="min-w-0 flex-1 text-[13px] text-muted-foreground">
      {label}
      <input
        inputMode="numeric"
        value={typed[key]}
        onChange={(event) => setTyped({ ...typed, [key]: event.target.value.replace(/\D/g, "") })}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && commit()}
        className={`${FIELD} mt-1 tabular-nums`}
      />
    </label>
  );

  return (
    <div className="space-y-4">
      <Slider.Root
        min={Math.floor(lowest / STEP) * STEP}
        max={Math.ceil(highest / STEP) * STEP}
        step={STEP}
        value={[from, to]}
        onValueChange={([low, high]) => set(low, high)}
        className="relative flex h-11 w-full touch-none select-none items-center"
      >
        <Slider.Track className="relative h-1 flex-1 rounded-full bg-foreground/15"><Slider.Range className="absolute h-full rounded-full bg-accent" /></Slider.Track>
        {["Lowest price", "Highest price"].map((label) => (
          <Slider.Thumb key={label} aria-label={label} className="block h-6 w-6 cursor-grab rounded-full border-2 border-accent bg-background shadow-md outline-none transition-transform focus-visible:ring-2 focus-visible:ring-accent active:scale-110" />
        ))}
      </Slider.Root>
      <div className="flex items-end gap-3">
        {box("from", "From (₹)")}
        {box("to", "To (₹)")}
      </div>
      <p className="text-[13px] text-muted-foreground">Pieces here cost {formatRupees(lowest)} to {formatRupees(highest)}.</p>
    </div>
  );
}
