import type { Wear } from "@/lib/size-chart";

interface Mark {
  /** Start and end of the measured line. */
  line: [number, number, number, number];
  /** Where the number sits. */
  at: [number, number];
}

const OUTLINES: Record<Wear, string> = {
  top: "M36 12 Q50 24 64 12 L84 22 L96 54 L82 60 L76 44 V118 H24 V44 L18 60 L4 54 L16 22 Z",
  bottom: "M26 8 H74 L82 142 H58 L50 56 L42 142 H18 Z",
  dress: "M36 8 Q50 22 64 8 L70 34 L66 56 L88 142 H12 L34 56 L30 34 Z",
};
const MARKS: Record<Wear, Mark[]> = {
  top: [{ line: [24, 50, 76, 50], at: [50, 50] }, { line: [24, 84, 76, 84], at: [50, 84] }, { line: [90, 14, 90, 118], at: [90, 90] }],
  bottom: [{ line: [26, 14, 74, 14], at: [50, 14] }, { line: [23, 42, 77, 42], at: [50, 42] }, { line: [21, 66, 51, 66], at: [34, 66] }, { line: [54, 60, 61, 140], at: [58, 104] }],
  dress: [{ line: [30, 32, 70, 32], at: [50, 32] }, { line: [34, 56, 66, 56], at: [50, 56] }, { line: [27, 84, 73, 84], at: [50, 84] }],
};
const DOT = 7.5;

/** Shows where each numbered measurement is taken. */
export function MeasureDiagram({ wear }: { wear: Wear }) {
  return (
    <svg viewBox="0 0 100 150" aria-hidden="true" className="w-full">
      <path d={OUTLINES[wear]} strokeWidth="1.4" strokeLinejoin="round" className="fill-foreground/[0.04] stroke-foreground/45" />
      {MARKS[wear].map(({ line: [x1, y1, x2, y2], at: [x, y] }, index) => (
        <g key={index}>
          <line {...{ x1, y1, x2, y2 }} strokeWidth="1.3" strokeDasharray="3 2.5" className="stroke-accent-rose" />
          <circle cx={x} cy={y} r={DOT} className="fill-accent" />
          <text x={x} y={y + 3.4} textAnchor="middle" fontSize="10" fontWeight="700" className="fill-black">{index + 1}</text>
        </g>
      ))}
    </svg>
  );
}
