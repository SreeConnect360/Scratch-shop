import { apiFetch, fetchDocumentUrl } from "./auth-session";
import { askApp, isInApp } from "./native-app";

/** Opens an invoice in a new tab, or in the app's own document screen. */
export async function openDocument(path: string, title: string): Promise<void> {
  if (isInApp() && path.startsWith("/")) {
    const response = await apiFetch(path);
    if (!response.ok) throw new Error("The document could not be loaded.");
    await askApp("showDocument", { title, html: await response.text() });
    return;
  }
  const url = await fetchDocumentUrl(path);
  if (!window.open(url, "_blank", "noopener") && !url.startsWith("blob:")) window.location.assign(url);
}
