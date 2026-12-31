import { apiFetch } from "./auth-session";

const pathOf = (orderId: string, file: string): string => `/api/orders/${encodeURIComponent(orderId)}/${file}`;

async function load(path: string): Promise<Response> {
  const response = await apiFetch(path);
  if (!response.ok) throw new Error("The invoice could not be loaded. Please try again.");
  return response;
}

/** The invoice as a page, to look at. */
export const loadInvoicePage = async (orderId: string): Promise<string> => withMargin(await (await load(pathOf(orderId, "print-invoice"))).text());

/** The margins of the paper belong to the PDF; on the screen the page needs its own. */
const withMargin = (html: string): string => html.replace("</head>", "<style>body{padding:44px 40px}</style></head>");

/** Saves the invoice as a PDF. */
export async function downloadInvoice(orderId: string): Promise<void> {
  const file = URL.createObjectURL(await (await load(pathOf(orderId, "invoice.pdf"))).blob());
  const link = document.createElement("a");
  link.href = file;
  link.download = `ReeVibes-invoice-${orderId}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  // The browser still reads the file for a moment after the click.
  window.setTimeout(() => URL.revokeObjectURL(file), 60_000);
}
