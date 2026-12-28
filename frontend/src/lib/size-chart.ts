import { getGroupName } from "./product-groups";

/** What is measured depends on where a piece is worn. */
export type Wear = "top" | "bottom" | "dress";
export type Department = "Women" | "Men";
export type Area = "chest" | "waist" | "hips" | "thigh" | "length" | "inseam";
/** Smallest and largest body, in cm, that a size is made for. Lengths have one number. */
export type Range = readonly [number, number];
export type SizeRow = { size: string } & Partial<Record<Area, Range>>;

export const AREAS: Record<Wear, readonly Area[]> = {
  top: ["chest", "waist", "length"],
  bottom: ["waist", "hips", "thigh", "inseam"],
  dress: ["chest", "waist", "hips"],
};

const LETTERS = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"] as const;
const OTHER_NAMES: Record<string, string> = { "2XL": "XXL", "3XL": "XXXL" };

/** Where one size ends the next begins, so each line is a list of edges: XS starts at the first, XXXL ends at the last. */
const EDGES: Record<Department, Record<"chest" | "waist" | "hips" | "thigh", readonly number[]>> = {
  Men: {
    chest: [86, 91, 96, 101, 107, 114, 122, 130],
    waist: [71, 76, 81, 86, 92, 99, 107, 115],
    hips: [85, 90, 95, 100, 106, 113, 121, 129],
    thigh: [50, 53, 56, 59, 62.5, 66.5, 71, 75.5],
  },
  Women: {
    chest: [78, 83, 88, 93, 99, 106, 114, 122],
    waist: [60, 65, 70, 75, 81, 88, 96, 104],
    hips: [85, 90, 95, 100, 106, 113, 121, 129],
    thigh: [49, 52, 55, 58, 61.5, 65.5, 70, 74.5],
  },
};
const TOP_LENGTH: Record<Department, number> = { Men: 66, Women: 58 };
const LENGTH_STEP = 2;
const INSEAM: Record<Department, number> = { Men: 81, Women: 76 };

/** Trousers sized in inches are named after the waist. The other lines grow with it. */
const INCH = 2.54;
const HALF_SIZE = 2.5;
const BY_INCHES: Record<Department, { from: number; hips: number; hipsStep: number; thigh: number; thighStep: number }> = {
  Men: { from: 32, hips: 98, hipsStep: 2, thigh: 58, thighStep: 1.3 },
  Women: { from: 28, hips: 97, hipsStep: 2.2, thigh: 56.5, thighStep: 1.3 },
};
const SMALLEST_INCHES = 22;
const LARGEST_INCHES = 50;

const around = (middle: number, half = HALF_SIZE): Range => [Math.round(middle - half), Math.round(middle + half)];

function letterRow(size: string, wear: Wear, department: Department): SizeRow | null {
  const name = size.toUpperCase();
  const index = LETTERS.indexOf((OTHER_NAMES[name] ?? name) as (typeof LETTERS)[number]);
  if (index < 0) return null;
  const edges = EDGES[department];
  const between = (area: keyof typeof edges): Range => [edges[area][index], edges[area][index + 1]];
  const length = TOP_LENGTH[department] + index * LENGTH_STEP;
  const inseam = INSEAM[department];
  if (wear === "bottom") return { size, waist: between("waist"), hips: between("hips"), thigh: between("thigh"), inseam: [inseam, inseam] };
  if (wear === "dress") return { size, chest: between("chest"), waist: between("waist"), hips: between("hips") };
  return { size, chest: between("chest"), waist: between("waist"), length: [length, length] };
}

function inchRow(size: string, department: Department): SizeRow | null {
  const inches = /^\d{2}$/.test(size) ? Number(size) : 0;
  if (inches < SMALLEST_INCHES || inches > LARGEST_INCHES) return null;
  const { from, hips, hipsStep, thigh, thighStep } = BY_INCHES[department];
  const steps = inches - from;
  const inseam = INSEAM[department];
  return {
    size,
    waist: around(inches * INCH),
    hips: around(hips + steps * hipsStep),
    thigh: around(thigh + steps * thighStep, 1.5),
    inseam: [inseam, inseam],
  };
}

interface SizedProduct {
  category?: string;
  type?: string;
  gender?: string;
  sizes?: readonly string[];
}

export function getWear({ category, type }: SizedProduct): Wear {
  const groups = [category, type].filter((name): name is string => Boolean(name)).map(getGroupName);
  if (groups.includes("Bottoms")) return "bottom";
  return groups.includes("Dresses") ? "dress" : "top";
}

/** Pieces for everyone follow the men's chart, as unisex clothing usually does. */
export const getDepartment = (gender: string | undefined): Department => (gender === "Women" ? "Women" : "Men");

/** The chart for the sizes this piece comes in, smallest first. Empty when a size has no measurements, like "Free size". */
export function getSizeChart(product: SizedProduct): SizeRow[] {
  const wear = getWear(product);
  const department = getDepartment(product.gender);
  const rows = [...new Set((product.sizes ?? []).map((size) => size.trim()))].map((size) =>
    letterRow(size, wear, department) ?? (wear === "bottom" ? inchRow(size, department) : null));
  if (rows.some((row) => row === null)) return [];
  const [main] = AREAS[wear];
  return (rows as SizeRow[]).sort((a, b) => (a[main]?.[0] ?? 0) - (b[main]?.[0] ?? 0));
}

export type LengthUnit = "cm" | "in";
const inUnit = (cm: number, unit: LengthUnit): string => (unit === "cm" ? String(Math.round(cm)) : String(Math.round((cm / INCH) * 2) / 2));

export function formatRange([low, high]: Range, unit: LengthUnit): string {
  return low === high ? inUnit(low, unit) : `${inUnit(low, unit)}–${inUnit(high, unit)}`;
}
