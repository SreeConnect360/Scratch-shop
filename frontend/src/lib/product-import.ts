import { createBlankDraft, fillFromText, matchCategory, parseMoney, type ProductDraft } from "./product-draft";

const COLUMNS = [
  "Product Name", "Description", "Category", "Gender", "Colour", "Fabric Material", "Product Information", "Brand",
  "Product Type", "Sizes", "Quantities", "Price", "Discounted Price", "Images URLs", "Cash on Delivery", "Discount on Card",
] as const;
type Column = (typeof COLUMNS)[number];

const EXAMPLE: readonly string[] = [
  "Classic Cotton Tee", "Everyday cotton t-shirt with a soft finish.", "T-Shirts", "Unisex", "Sage Green", "100% Cotton", "",
  "ReeVibes", "Casual T-Shirt", "S,M,L", "12,5,10", "1299", "999", "https://example.com/front.jpg,https://example.com/back.jpg", "No", "Yes",
];

/** An empty cell means no, as for every new product. */
const YES = /^(y|yes|true|1|on|enabled?|allowed)$/i;
/** The percentage on the card is shown unless the sheet says no. */
const NO = /^(n|no|false|0|off|disabled?|hidden?)$/i;

const splitList = (text: string): string[] => text.split(",").map((part) => part.trim()).filter(Boolean);

function readGender(text: string): ProductDraft["gender"] {
  const word = text.toLowerCase();
  if (word.startsWith("wom")) return "Women";
  return word.startsWith("men") ? "Men" : "Unisex";
}

/** Rows of a sheet as drafts. Anything missing stays empty so the owner is asked for it, not given a made-up value. */
export function readProductRows(rows: readonly (readonly unknown[])[], categories: readonly string[]): ProductDraft[] {
  const headers = (rows[0] ?? []).map((header) => String(header ?? "").trim().toLowerCase());
  if (!headers.includes("product name")) throw new Error('The sheet has no "Product Name" column. Download the template to see the layout.');
  const read = (row: readonly unknown[], column: Column): string => {
    const index = headers.indexOf(column.toLowerCase());
    return index === -1 ? "" : String(row[index] ?? "").trim();
  };
  return rows.slice(1).filter((row) => read(row, "Product Name")).map((row, rowIndex) => {
    const price = parseMoney(read(row, "Price"));
    const salePrice = parseMoney(read(row, "Discounted Price"));
    const quantities = splitList(read(row, "Quantities"));
    const blank = createBlankDraft();
    // Colour, fabric, care and the search texts are read from the title and description where the sheet leaves them out.
    return fillFromText(blank, {
      ...blank,
      sku: `${blank.sku}-${rowIndex + 1}`,
      name: read(row, "Product Name"),
      brand: read(row, "Brand") || blank.brand,
      description: read(row, "Description"),
      category: matchCategory(read(row, "Category"), categories),
      gender: read(row, "Gender") ? readGender(read(row, "Gender")) : blank.gender,
      price: String(salePrice || price || ""),
      oldPrice: salePrice && price > salePrice ? String(price) : "",
      photos: splitList(read(row, "Images URLs")),
      sizes: splitList(read(row, "Sizes")).map((size, index) => ({ size, units: quantities[index] ?? "" })),
      color: read(row, "Colour"),
      fabric: read(row, "Fabric Material"),
      type: read(row, "Product Type"),
      details: read(row, "Product Information"),
      codEnabled: YES.test(read(row, "Cash on Delivery")),
      showCardDiscount: !NO.test(read(row, "Discount on Card")),
    }, categories);
  });
}

export async function readProductFile(file: File, categories: readonly string[]): Promise<ProductDraft[]> {
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const rows = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1 });
  const drafts = readProductRows(rows, categories);
  if (drafts.length === 0) throw new Error("The sheet has no products in it.");
  return drafts;
}

export async function downloadProductTemplate(): Promise<void> {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[...COLUMNS], [...EXAMPLE]]), "Products");
  XLSX.writeFile(book, "reevibes-products-template.xlsx");
}
