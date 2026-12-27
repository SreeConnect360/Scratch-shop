import { BACKEND_URL } from "./config";

/** Photos from customers are saved as a path on our server; older ones as a full address. */
export const photoAddress = (path: string): string => (path.startsWith("/api/") ? `${BACKEND_URL}${path}` : path);

export const photoList = (saved: unknown): string[] => {
  const paths = Array.isArray(saved) ? saved.map(String) : typeof saved === "string" ? saved.split(",") : [];
  return paths.map((path) => path.trim()).filter(Boolean).map(photoAddress);
};
