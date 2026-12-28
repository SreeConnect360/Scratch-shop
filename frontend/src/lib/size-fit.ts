import { AREAS, type Area, type Department, type SizeRow, type Wear } from "./size-chart";

/** Smaller, average or larger than most people of this height and weight. */
export type Build = -1 | 0 | 1;
export type Preference = "close" | "designed" | "relaxed";

export interface Body {
  department: Department;
  height: number;
  weight: number;
  chest: Build;
  stomach: Build;
  hips: Build;
  legs: Build;
  preference: Preference;
}

export const LIMITS = { height: { min: 140, max: 210 }, weight: { min: 35, max: 160 } } as const;

export const AVERAGE_BODY: Record<Department, Body> = {
  Women: { department: "Women", height: 160, weight: 58, chest: 0, stomach: 0, hips: 0, legs: 0, preference: "designed" },
  Men: { department: "Men", height: 173, weight: 70, chest: 0, stomach: 0, hips: 0, legs: 0, preference: "designed" },
};

/** Measurements of a well-known body, and how fast each one grows when weight does. */
const REFERENCE: Record<Department, { height: number; weight: number; chest: number; waist: number; hips: number; thigh: number }> = {
  Women: { height: 165, weight: 60, chest: 90, waist: 72, hips: 97, thigh: 56.5 },
  Men: { height: 178, weight: 75, chest: 98.5, waist: 83.5, hips: 98, thigh: 58 },
};
const GROWTH = { chest: 0.55, waist: 0.8, hips: 0.5, thigh: 0.55 };
const BUILD_CM = { chest: 4, waist: 4.5, hips: 4, thigh: 2.5 };
const PREFERRED_ROOM: Record<Preference, number> = { close: -0.5, designed: 0, relaxed: 0.7 };

const IDEAL_TOP_LENGTH: Record<Department, number> = { Men: 70, Women: 62 };
const TOP_LENGTH_PER_CM = 0.3;
const INSEAM_SHARE: Record<Department, number> = { Men: 0.455, Women: 0.46 };
const LENGTH_SIZE = 5;

/** Best guess of the body in cm. A tape measure is better, which the chart is for. */
export function estimateBody(body: Body): Record<Area, number> {
  const known = REFERENCE[body.department];
  const fullness = body.weight / known.weight / (body.height / known.height);
  const girth = (area: keyof typeof GROWTH, build: Build) => known[area] * fullness ** GROWTH[area] + build * BUILD_CM[area];
  return {
    chest: girth("chest", body.chest),
    waist: girth("waist", body.stomach),
    hips: girth("hips", body.hips),
    thigh: girth("thigh", body.legs),
    length: IDEAL_TOP_LENGTH[body.department] + (body.height - known.height) * TOP_LENGTH_PER_CM,
    inseam: body.height * INSEAM_SHARE[body.department],
  };
}

/** How much each part decides. Lengths are shown, but do not change the size. */
const WEIGHTS: Record<Wear, Partial<Record<Area, number>>> = {
  top: { chest: 0.7, waist: 0.3 },
  bottom: { waist: 0.6, hips: 0.3, thigh: 0.1 },
  dress: { chest: 0.4, waist: 0.35, hips: 0.25 },
};
const TIGHT_IS_WORSE = 1.2;

const IDEAL_WITHIN = 0.45;
const FAR_OFF = 1.1;
const GIRTH_WORDS = ["Tight", "Close", "Ideal", "Roomy", "Loose"] as const;
const LENGTH_WORDS = ["Very short", "Short", "Ideal", "Long", "Very long"] as const;

export interface AreaFit {
  area: Area;
  /** In sizes: below zero is too small, above zero too big. */
  ease: number;
  word: string;
}

export interface SizeFit {
  size: string;
  match: number;
  areas: AreaFit[];
}

export interface Advice {
  best: SizeFit;
  fits: SizeFit[];
  /** Where the shopper stands between the sizes: 1.5 is halfway from the second to the third. */
  position: number;
  explanation: string;
}

const isLengthwise = (area: Area) => area === "length" || area === "inseam";
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function describe(ease: number, area: Area): string {
  const words = isLengthwise(area) ? LENGTH_WORDS : GIRTH_WORDS;
  if (Math.abs(ease) <= IDEAL_WITHIN) return words[2];
  if (ease < 0) return ease < -FAR_OFF ? words[0] : words[1];
  return ease > FAR_OFF ? words[4] : words[3];
}

const PERFECT_MATCH = 98;
const LOST_PER_SIZE = 42;
const POOREST_MATCH = 20;

function rateSize(row: SizeRow, wear: Wear, measured: Record<Area, number>, room: number): SizeFit {
  let lost = 0;
  const areas = AREAS[wear].flatMap((area): AreaFit[] => {
    const range = row[area];
    if (!range) return [];
    const [low, high] = range;
    const middle = (low + high) / 2;
    const ease = isLengthwise(area) ? (middle - measured[area]) / LENGTH_SIZE : (middle - measured[area]) / (high - low);
    const off = isLengthwise(area) ? 0 : ease - room;
    lost += (WEIGHTS[wear][area] ?? 0) * Math.abs(off) * (off < 0 ? TIGHT_IS_WORSE : 1);
    return [{ area, ease, word: describe(ease, area) }];
  });
  return { size: row.size, match: Math.round(clamp(PERFECT_MATCH - lost * LOST_PER_SIZE, POOREST_MATCH, PERFECT_MATCH)), areas };
}

const mainEase = (fit: SizeFit, wear: Wear, room: number): number =>
  fit.areas.reduce((sum, { area, ease }) => sum + (WEIGHTS[wear][area] ?? 0) * (ease - room), 0);

/** Place on the line of sizes where nothing would be too small or too big. */
function findPosition(fits: SizeFit[], wear: Wear, room: number): number {
  const eases = fits.map((fit) => mainEase(fit, wear, room));
  if (eases[0] >= 0) return Math.max(-1, -eases[0]);
  const next = eases.findIndex((ease) => ease >= 0);
  if (next < 0) return eases.length - 1 + Math.min(1, -eases[eases.length - 1]);
  return next - eases[next] / (eases[next] - eases[next - 1]);
}

const NEAR = 0.25;
const OUTSIDE = 0.6;

function explain(fits: SizeFit[], best: number, position: number): string {
  const name = (index: number) => fits[index].size;
  if (position < -OUTSIDE) return `${name(0)} is our smallest size here, and it may feel roomy on you.`;
  if (position > fits.length - 1 + OUTSIDE) return `${name(fits.length - 1)} is our largest size here, and it may feel tight on you.`;
  const other = position > best ? best + 1 : best - 1;
  if (Math.abs(position - best) <= NEAR || !fits[other]) return `${name(best)} is made for measurements like yours.`;
  return other > best
    ? `You are between ${name(best)} and ${name(other)}. ${name(best)} sits closer, ${name(other)} gives more room.`
    : `You are between ${name(other)} and ${name(best)}. ${name(best)} gives more room, ${name(other)} sits closer.`;
}

export function adviseSize(chart: SizeRow[], wear: Wear, body: Body): Advice | null {
  if (chart.length === 0) return null;
  const measured = estimateBody(body);
  const room = PREFERRED_ROOM[body.preference];
  const fits = chart.map((row) => rateSize(row, wear, measured, room));
  const position = findPosition(fits, wear, room);
  const best = clamp(Math.round(position), 0, fits.length - 1);
  return { best: fits[best], fits, position, explanation: explain(fits, best, position) };
}

const CM_PER_INCH = 2.54;
const INCHES_PER_FOOT = 12;
const LBS_PER_KG = 2.2046;

export function toFeet(cm: number): string {
  const inches = Math.round(cm / CM_PER_INCH);
  return `${Math.floor(inches / INCHES_PER_FOOT)}′${inches % INCHES_PER_FOOT}″`;
}
export const toPounds = (kg: number): number => Math.round(kg * LBS_PER_KG);
