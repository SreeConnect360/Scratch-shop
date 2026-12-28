import { Check } from "@/components/icons";
import type { Preference } from "@/lib/size-fit";
import type { Wear } from "@/lib/size-chart";
import { cn } from "@/lib/utils";
import { PieceGlyph } from "./glyphs";
import { StepTitle } from "./parts";

const CHOICES: { id: Preference; label: string; text: Record<Wear, string> }[] = [
  { id: "close", label: "Close", text: { top: "Follows the body. Sharp and neat.", bottom: "Snug at the waist and slim on the leg.", dress: "Follows your curves." } },
  { id: "designed", label: "As designed", text: { top: "The shape the designer had in mind.", bottom: "Sits at the waist the way it was cut.", dress: "The shape the designer had in mind." } },
  { id: "relaxed", label: "Relaxed", text: { top: "Room to move and to layer underneath.", bottom: "Easy waist and room in the leg.", dress: "Loose and easy to move in." } },
];

export function PreferenceStep({ value, wear, onChange }: { value: Preference; wear: Wear; onChange: (value: Preference) => void }) {
  return (
    <div className="space-y-5">
      <StepTitle title="How do you like it to fit?">We choose the size around the way you wear it.</StepTitle>
      <div className="space-y-3">
        {CHOICES.map(({ id, label, text }) => {
          const isChosen = value === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={isChosen}
              onClick={() => onChange(id)}
              className={cn("flex w-full cursor-pointer items-center gap-4 rounded-2xl border-2 px-4 py-3.5 text-left transition-colors", isChosen ? "border-accent bg-accent/10" : "border-foreground/10 hover:border-foreground/30")}
            >
              <PieceGlyph wear={wear} preference={id} />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{label}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{text[wear]}</span>
              </span>
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border", isChosen ? "border-accent bg-accent text-black" : "border-foreground/25")}>{isChosen && <Check className="h-3.5 w-3.5" />}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
