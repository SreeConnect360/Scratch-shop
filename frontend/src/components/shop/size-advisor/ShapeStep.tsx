import type { Body, Build } from "@/lib/size-fit";
import type { Wear } from "@/lib/size-chart";
import { cn } from "@/lib/utils";
import { ShapeGlyph, type ShapeArea } from "./glyphs";
import { LABEL, StepTitle } from "./parts";

const BUILDS: Build[] = [-1, 0, 1];
const QUESTIONS: Record<ShapeArea, { label: string; words: [string, string, string] }> = {
  chest: { label: "Chest", words: ["Slimmer", "Average", "Broader"] },
  stomach: { label: "Stomach", words: ["Flatter", "Average", "Rounder"] },
  hips: { label: "Hips", words: ["Narrower", "Average", "Fuller"] },
  legs: { label: "Thighs", words: ["Slimmer", "Average", "Fuller"] },
};
const ASKED: Record<Wear, ShapeArea[]> = {
  top: ["chest", "stomach"],
  bottom: ["stomach", "hips", "legs"],
  dress: ["chest", "stomach", "hips"],
};

export function ShapeStep({ body, wear, onChange }: { body: Body; wear: Wear; onChange: (change: Partial<Body>) => void }) {
  return (
    <div className="space-y-4">
      <StepTitle title="Your shape">Only what matters for this piece. Not sure? Leave it at average.</StepTitle>
      {ASKED[wear].map((area) => {
        const { label, words } = QUESTIONS[area];
        return (
          <div key={area} role="group" aria-label={label}>
            <span className={LABEL}>{label}</span>
            <div className="mt-1.5 grid grid-cols-3 gap-2.5">
              {BUILDS.map((build, index) => {
                const isChosen = body[area] === build;
                return (
                  <button
                    key={build}
                    type="button"
                    aria-pressed={isChosen}
                    onClick={() => onChange({ [area]: build })}
                    className={cn("flex cursor-pointer flex-col items-center gap-0.5 rounded-2xl border-2 px-2 py-2 text-sm transition-colors", isChosen ? "border-accent bg-accent/10 font-bold" : "border-foreground/10 text-muted-foreground hover:border-foreground/30 hover:text-foreground")}
                  >
                    <ShapeGlyph area={area} build={build} />
                    {words[index]}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
