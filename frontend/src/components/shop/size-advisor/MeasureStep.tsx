import type { CSSProperties } from "react";
import { Lock, Minus, Plus } from "@/components/icons";
import { AVERAGE_BODY, LIMITS, toFeet, toPounds, type Body } from "@/lib/size-fit";
import type { Department, Wear } from "@/lib/size-chart";
import { cn } from "@/lib/utils";
import { BodyFigure } from "./BodyFigure";
import { UnitSwitch } from "./UnitSwitch";
import { LABEL, StepTitle } from "./parts";

export interface Units {
  height: "cm" | "ft";
  weight: "kg" | "lbs";
}

interface MeasureStepProps {
  body: Body;
  wear: Wear;
  units: Units;
  estimate: string;
  onChange: (change: Partial<Body>) => void;
  onUnits: (change: Partial<Units>) => void;
}

const DEPARTMENTS: { id: Department; label: string }[] = [
  { id: "Women", label: "Women" },
  { id: "Men", label: "Men" },
];
const ROUND =
  "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-foreground/20 transition-colors hover:border-accent hover:text-accent-rose disabled:cursor-default disabled:opacity-35";

interface MeasureProps {
  label: string;
  value: number;
  shown: string;
  unit?: string;
  limits: { min: number; max: number };
  children: React.ReactNode;
  onChange: (value: number) => void;
}

function Measure({ label, value, shown, unit, limits: { min, max }, children, onChange }: MeasureProps) {
  const filled = `${((value - min) / (max - min)) * 100}%`;
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className={LABEL}>{label}</span>
        {children}
      </div>
      <p className="mt-0.5 text-3xl tabular-nums sm:text-4xl">
        {shown}
        {unit && <span className="ml-1.5 text-sm text-muted-foreground">{unit}</span>}
      </p>
      <div className="mt-1.5 flex items-center gap-2.5">
        <button type="button" aria-label={`Less ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)} className={ROUND}>
          <Minus className="h-4 w-4" />
        </button>
        <input
          type="range"
          min={min}
          max={max}
          value={value}
          aria-label={label}
          aria-valuetext={`${shown} ${unit ?? ""}`.trim()}
          onChange={(event) => onChange(Number(event.target.value))}
          style={{ "--filled": filled } as CSSProperties}
          className="fit-slider min-w-0 flex-1"
        />
        <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)} className={ROUND}>
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function MeasureStep({ body, wear, units, estimate, onChange, onUnits }: MeasureStepProps) {
  const isFeet = units.height === "ft";
  const isPounds = units.weight === "lbs";
  return (
    <div className="space-y-4">
      <StepTitle title="Let's find your fit">Your height and weight are all we need. Drag to adjust.</StepTitle>

      <div role="group" aria-label="Body type" className="grid grid-cols-2 gap-1 rounded-full border border-foreground/15 p-1">
        {DEPARTMENTS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={body.department === id}
            onClick={() => body.department !== id && onChange(AVERAGE_BODY[id])}
            className={cn("min-h-10 cursor-pointer rounded-full text-sm font-semibold transition-colors", body.department === id ? "bg-accent text-black" : "text-muted-foreground hover:text-foreground")}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[88px_1fr] gap-4 sm:grid-cols-[124px_1fr] sm:gap-5">
        <div className="max-h-64 rounded-2xl border border-foreground/10 bg-surface p-2">
          <BodyFigure body={body} wear={wear} />
        </div>
        <div className="flex min-w-0 flex-col justify-between gap-4">
          <Measure label="Height" value={body.height} shown={isFeet ? toFeet(body.height) : String(body.height)} unit={isFeet ? undefined : "cm"} limits={LIMITS.height} onChange={(height) => onChange({ height })}>
            <UnitSwitch label="Height in" value={units.height} options={["cm", "ft"]} onChange={(height) => onUnits({ height })} />
          </Measure>
          <Measure label="Weight" value={body.weight} shown={String(isPounds ? toPounds(body.weight) : body.weight)} unit={units.weight} limits={LIMITS.weight} onChange={(weight) => onChange({ weight })}>
            <UnitSwitch label="Weight in" value={units.weight} options={["kg", "lbs"]} onChange={(weight) => onUnits({ weight })} />
          </Measure>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-accent/40 bg-accent/10 px-4 py-2.5">
        <div>
          <p className={LABEL}>First guess</p>
          <p className="mt-0.5 text-sm text-muted-foreground">Gets better in the next two steps</p>
        </div>
        <p aria-live="polite" className="text-3xl">
          <span className="sr-only">Size </span>
          {estimate}
        </p>
      </div>
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Lock className="h-3.5 w-3.5 shrink-0" /> Kept only on this device, so every piece can show your size.
      </p>
    </div>
  );
}
