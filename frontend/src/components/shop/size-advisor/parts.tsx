import type { ReactNode } from "react";
import type { Area } from "@/lib/size-chart";

export const LABEL = "text-[11px] font-bold uppercase tracking-widest text-accent-rose";

export const AREA_NAMES: Record<Area, string> = { chest: "Chest", waist: "Waist", hips: "Hips", thigh: "Thigh", length: "Length", inseam: "Inside leg" };

export function StepTitle({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="font-serif text-2xl leading-tight">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}
