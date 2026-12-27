import { parseAddressComponents } from "./locationService";

export interface AddressDraft {
  name: string;
  phone: string;
  street: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
}

const PHONE_DIGITS = 10;

/** Addresses were saved in several formats over time; this reads all of them. */
export function readAddress(saved: unknown, owner: { name: string; phone: string }): AddressDraft {
  const value = (typeof saved === "string" && saved.trim().startsWith("{") ? parse(saved) : saved) as Record<string, unknown> | string | null;
  const fields: Record<string, unknown> = value && typeof value === "object" ? value : { address: String(value ?? "") };
  if (typeof fields.raw === "string") return readAddress(fields.raw, owner);
  const { street, city, district, stateVal, pincode } = parseAddressComponents({
    ...fields,
    street: fields.street_address ?? fields.street,
    pincode: String(fields.zip_code ?? fields.zip ?? fields.pincode ?? ""),
  });
  return {
    name: String(fields.full_name ?? fields.name ?? owner.name),
    phone: String(fields.phone ?? owner.phone),
    street, city, district, state: stateVal, pincode,
  };
}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

export const addressLines = ({ street, city, district, state, pincode }: AddressDraft): string[] =>
  [street, [...new Set([city, district])].filter(Boolean).join(", "), [state, pincode].filter(Boolean).join(" ")].filter(Boolean);

/** The saved text also carries the whole address in one line, which orders and parcels use. */
export function writeAddress(draft: AddressDraft): string {
  const clean = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value.trim()])) as unknown as AddressDraft;
  const { street, city, district, state, pincode } = clean;
  return JSON.stringify({ ...clean, address: `${[street, city, district, state].filter(Boolean).join(", ")} - ${pincode}` });
}

/** What still has to be corrected, or null when the address can be saved. */
export function addressProblem({ name, phone, street, city, state, pincode }: AddressDraft): string | null {
  if (!name.trim()) return "Enter the name of the person who receives the parcel.";
  if (phone.replace(/\D/g, "").length < PHONE_DIGITS) return "Enter a phone number with at least 10 digits. The courier calls it.";
  if (!/^[1-9]\d{5}$/.test(pincode.trim())) return "Enter a 6-digit pincode.";
  if (!street.trim()) return "Enter the house number, street and area.";
  if (!city.trim()) return "Enter the city or town.";
  if (!state.trim()) return "Choose the state.";
  return null;
}
