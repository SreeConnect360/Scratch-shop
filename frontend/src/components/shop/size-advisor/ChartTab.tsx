import { useState } from "react";
import { AREAS, formatRange, type Area, type LengthUnit, type SizeRow, type Wear } from "@/lib/size-chart";
import { cn } from "@/lib/utils";
import { MeasureDiagram } from "./MeasureDiagram";
import { AREA_NAMES } from "./parts";
import { UnitSwitch } from "./UnitSwitch";

const HOW_TO: Record<Area, string> = {
  chest: "Around the fullest part, tape level under the arms.",
  waist: "Around the narrowest part, without pulling the tape in.",
  hips: "Around the fullest part of your seat, feet together.",
  thigh: "Around the widest part of one leg, just below the seat.",
  length: "Of the piece itself, from the shoulder down to the hem.",
  inseam: "From the top of the inside leg down to the ankle.",
};
const TITLES: Record<Wear, string> = { top: "Tops size chart", bottom: "Bottoms size chart", dress: "Dress size chart" };

interface ChartTabProps {
  chart: SizeRow[];
  wear: Wear;
  /** The shopper's own size, once it is known. */
  yourSize?: string;
}

export function ChartTab({ chart, wear, yourSize }: ChartTabProps) {
  const [unit, setUnit] = useState<LengthUnit>("cm");
  const areas = AREAS[wear];
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-serif text-2xl leading-tight">{TITLES[wear]}</h3>
        <UnitSwitch label="Chart in" value={unit} options={["cm", "in"]} onChange={setUnit} />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-foreground/10">
        <table className="w-full text-center text-sm tabular-nums">
          <thead className="bg-surface text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-2 py-3 font-bold">Size</th>
              {areas.map((area) => <th key={area} scope="col" className="px-2 py-3 font-bold">{AREA_NAMES[area]}</th>)}
            </tr>
          </thead>
          <tbody>
            {chart.map((row) => (
              <tr key={row.size} className={cn("border-t border-foreground/10", row.size === yourSize && "bg-accent/15 font-bold")}>
                <th scope="row" className="px-2 py-3 font-bold">{row.size}{row.size === yourSize && <span className="block text-[11px] text-accent-rose">Yours</span>}</th>
                {areas.map((area) => <td key={area} className="whitespace-nowrap px-2 py-3">{row[area] ? formatRange(row[area], unit) : "–"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-[104px_1fr] items-start gap-5 rounded-2xl border border-foreground/10 p-4">
        <MeasureDiagram wear={wear} />
        <ol className="space-y-3 text-sm">
          {areas.map((area, index) => (
            <li key={area} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-black">{index + 1}</span>
              <span><b>{AREA_NAMES[area]}.</b> <span className="text-muted-foreground">{HOW_TO[area]}</span></span>
            </li>
          ))}
        </ol>
      </div>
      <p className="text-xs text-muted-foreground">A general guide for each size. Pieces can differ a little from one another.</p>
    </div>
  );
}
