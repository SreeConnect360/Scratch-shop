import { cn } from "@/lib/utils";

interface UnitSwitchProps<T extends string> {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}

export function UnitSwitch<T extends string>({ label, value, options, onChange }: UnitSwitchProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn("relative min-h-8 min-w-10 cursor-pointer px-1.5 text-xs uppercase tracking-wider transition-colors after:absolute after:inset-x-1.5 after:bottom-0.5 after:h-0.5 after:rounded-full", value === option ? "font-bold after:bg-accent" : "text-muted-foreground hover:text-foreground")}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
