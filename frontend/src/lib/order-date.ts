const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-12-26T16:21:58.166Z" → "26 Dec 2026". Text that is not a date is shown as it was saved. */
export function formatOrderDate(value: string | null | undefined): string {
  if (!value) return "Recent";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    // A bare date is a calendar day, so the viewer's time zone must not move it.
    timeZone: DATE_ONLY.test(value) ? "UTC" : "Asia/Kolkata",
  });
}
