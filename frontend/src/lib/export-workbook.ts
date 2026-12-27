import type { ExportSheet } from "./customer-records";

const MAX_COLUMN_WIDTH = 60;
const MIN_COLUMN_WIDTH = 10;

function getColumnWidths(rows: ExportSheet["rows"]) {
  return Object.keys(rows[0] ?? {}).map((key) => {
    const longest = Math.max(key.length, ...rows.map((row) => String(row[key] ?? "").length));
    return { wch: Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, longest + 2)) };
  });
}

/** Downloads an Excel file. The Excel library is only fetched when someone exports. */
export async function downloadWorkbook(fileName: string, sheets: readonly ExportSheet[]): Promise<void> {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  sheets.filter(({ rows }) => rows.length > 0).forEach(({ name, rows }) => {
    const sheet = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(book, { ...sheet, "!cols": getColumnWidths(rows) }, name);
  });
  XLSX.writeFile(book, `${fileName}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
