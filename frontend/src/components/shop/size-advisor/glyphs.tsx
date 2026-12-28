import type { Build, Preference } from "@/lib/size-fit";
import type { Wear } from "@/lib/size-chart";

export type ShapeArea = "chest" | "stomach" | "hips" | "legs";

const LINE = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Outline of the part in question; the second list is the rest of the body, drawn quietly. */
function shapePaths(area: ShapeArea, build: Build): { shape: string[]; around: string[] } {
  if (area === "chest") {
    const half = 11 + build * 2.5;
    return {
      shape: [`M${24 - half - 3} 14 C${24 - half} 20 ${24 - half} 24 ${24 - half + 1} 28 L${24 - 7.5} 42 H${24 + 7.5} L${24 + half - 1} 28 C${24 + half} 24 ${24 + half} 20 ${24 + half + 3} 14 C${24 + half - 2} 10 29 11 28 6 H20 C19 11 ${24 - half + 2} 10 ${24 - half - 3} 14 Z`],
      around: [`M${24 - half + 2.5} 24 Q19 28 24 25 Q29 28 ${24 + half - 2.5} 24`],
    };
  }
  if (area === "stomach") {
    const out = 31 + build * 5;
    return { shape: [`M19 6 C15 14 20 26 17 42 H29 C${out + 2} 34 ${out} 22 29 16 C28 12 27 9 27 6 Z`], around: [] };
  }
  if (area === "hips") {
    const half = 13 + build * 3.5;
    return { shape: [`M16 6 C18 14 ${24 - half} 18 ${24 - half} 27 C${24 - half} 34 ${24 - half + 2} 38 ${24 - half + 3} 42 H22.5 L24 32 L25.5 42 H${24 + half - 3} C${24 + half - 2} 38 ${24 + half} 34 ${24 + half} 27 C${24 + half} 18 30 14 32 6 Z`], around: [] };
  }
  const thigh = 11 + build * 2.5;
  return { shape: [-1, 1].map((side) => `M24 10 H${24 + side * 11} C${24 + side * (thigh + 4)} 20 ${24 + side * thigh} 28 ${24 + side * 8} 42 H${24 + side * 3.5} C${24 + side * 3} 28 ${24 + side * 1.5} 20 24 14 Z`), around: [] };
}

export function ShapeGlyph({ area, build }: { area: ShapeArea; build: Build }) {
  const { shape, around } = shapePaths(area, build);
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="h-13 w-13" {...LINE}>
      {shape.map((path) => <path key={path} d={path} className="fill-accent/15" />)}
      {around.map((path) => <path key={path} d={path} opacity="0.5" />)}
    </svg>
  );
}

const EXTRA_WIDTH: Record<Preference, number> = { close: -2.5, designed: 0, relaxed: 3 };

function piecePath(wear: Wear, extra: number): string {
  const half = 8 + extra;
  if (wear === "bottom") return `M${20 - 7} 5 H${20 + 7} L${20 + half + 1} 36 H${20 + 2.5} L20 16 L${20 - 2.5} 36 H${20 - half - 1} Z`;
  if (wear === "dress") return `M15 4 Q20 9 25 4 L${20 + half - 2} 16 L${20 + half + 5} 36 H${20 - half - 5} L${20 - half + 2} 16 Z`;
  return `M15 6 Q20 10 25 6 L${20 + half + 6} 11 L${20 + half + 4} 18 L${20 + half} 16 V34 H${20 - half} V16 L${20 - half - 4} 18 L${20 - half - 6} 11 Z`;
}

export function PieceGlyph({ wear, preference }: { wear: Wear; preference: Preference }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className="h-11 w-11 shrink-0" {...LINE}>
      <path d={piecePath(wear, EXTRA_WIDTH[preference])} className="fill-accent/15" />
    </svg>
  );
}
