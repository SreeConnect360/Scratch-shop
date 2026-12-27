export interface DialingCode {
  code: string;
  digits: number;
}

const DEFAULT_CODE = "+91";
const DEFAULT_DIGITS = 10;

/** Splits a saved phone number into its dialing code and local digits, whatever format it was saved in. */
export function splitPhone(saved: string | null | undefined, codes: readonly DialingCode[]): { code: string; number: string } {
  const raw = (saved || "").trim();
  // Longest code first, so +971 is never read as a shorter code that starts the same way.
  const match = [...codes].sort((a, b) => b.code.length - a.code.length).find(c => raw.startsWith(c.code));
  if (match) return { code: match.code, number: raw.slice(match.code.length).replace(/\D/g, "") };

  const digits = raw.replace(/\D/g, "").replace(/^0+/, "");
  const hasCountryPrefix = digits.length === DEFAULT_DIGITS + 2 && digits.startsWith("91");
  return { code: DEFAULT_CODE, number: hasCountryPrefix ? digits.slice(2) : digits };
}

/** The customer's own number, or the one on their first saved address when the profile has none. */
export function getContactPhone(
  profilePhone: string | null | undefined,
  addresses: readonly unknown[] | null | undefined,
): { phone: string; isFromAddress: boolean } {
  const own = (profilePhone || "").trim();
  if (own) return { phone: own, isFromAddress: false };
  const fromAddress = (addresses || []).map(readAddressPhone).find(Boolean) || "";
  return { phone: fromAddress, isFromAddress: Boolean(fromAddress) };
}

function readAddressPhone(address: unknown): string {
  const value = typeof address === "string" ? parseJson(address) : address;
  if (!value || typeof value !== "object") return "";
  const { phone, phoneNumber } = value as { phone?: unknown; phoneNumber?: unknown };
  return String(phone || phoneNumber || "").trim();
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null; // Older addresses are plain text and carry no separate phone number.
  }
}
