import { LIMITS, type Body, type Build, type Preference } from "./size-fit";

/** Kept on this device only. It is never sent to the shop. */
const KEY = "reevibes_size_profile";
const PREFERENCES: Preference[] = ["close", "designed", "relaxed"];

const asBuild = (value: unknown): Build => (value === -1 || value === 1 ? value : 0);
const isWithin = (value: unknown, { min, max }: { min: number; max: number }): value is number =>
  typeof value === "number" && value >= min && value <= max;

/** Null for anything that is not a complete, sensible profile. */
export function parseProfile(text: string | null): Body | null {
  try {
    const saved = JSON.parse(text ?? "null");
    if (saved?.department !== "Women" && saved?.department !== "Men") return null;
    if (!isWithin(saved.height, LIMITS.height) || !isWithin(saved.weight, LIMITS.weight)) return null;
    return {
      department: saved.department,
      height: saved.height,
      weight: saved.weight,
      chest: asBuild(saved.chest),
      stomach: asBuild(saved.stomach),
      hips: asBuild(saved.hips),
      legs: asBuild(saved.legs),
      preference: PREFERENCES.includes(saved.preference) ? saved.preference : "designed",
    };
  } catch {
    return null;
  }
}

export function readProfile(): Body | null {
  try {
    return parseProfile(window.localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

/** Private browsing can refuse to keep it; the advice still works for this visit. */
export function saveProfile(body: Body): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(body));
  } catch (error) {
    console.warn("Your measurements could not be kept on this device:", error);
  }
}
