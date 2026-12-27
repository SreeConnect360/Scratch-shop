import { Star } from "@/components/icons";
import { cn } from "@/lib/utils";

const WORDS = ["", "Poor", "Not great", "Okay", "Good", "Excellent"];

interface StarPickerProps {
  value: number;
  onChange: (stars: number) => void;
  label: string;
  size?: "sm" | "lg";
}

export function StarPicker({ value, onChange, label, size = "lg" }: StarPickerProps) {
  return (
    <div className="flex items-center gap-2">
      <div role="radiogroup" aria-label={label} className="flex">
        {[1, 2, 3, 4, 5].map((stars) => (
          <button
            key={stars}
            type="button"
            role="radio"
            aria-checked={value === stars}
            aria-label={`${stars} ${stars === 1 ? "star" : "stars"}, ${WORDS[stars]}`}
            onClick={() => onChange(stars)}
            className="flex h-11 w-10 cursor-pointer items-center justify-center"
          >
            <Star className={cn(size === "lg" ? "h-8 w-8" : "h-6 w-6", stars <= value ? "text-amber-400" : "text-foreground/25")} />
          </button>
        ))}
      </div>
      {size === "lg" && <span aria-hidden="true" className="text-sm font-semibold text-foreground">{WORDS[value]}</span>}
    </div>
  );
}
