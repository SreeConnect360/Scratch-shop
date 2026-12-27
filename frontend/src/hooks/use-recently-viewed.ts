import { useEffect, useState } from "react";

const GUEST_KEY = "reevibes:recently_viewed:guest";
const LEGACY_KEY = "reevibes:recently_viewed";
const UPDATED_EVENT = "reevibes:recently_viewed_updated";

function readIds(userId: string | undefined): string[] {
  try {
    const key = userId ? `reevibes:recently_viewed:${userId}` : GUEST_KEY;
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? localStorage.getItem(LEGACY_KEY) ?? "[]");
    return Array.isArray(ids) ? ids.map(String) : [];
  } catch {
    return []; // Storage can be blocked or damaged; the section simply stays hidden.
  }
}

/** Ids of the products this visitor opened last, newest first. */
export function useRecentlyViewed(userId: string | undefined): string[] {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const load = () => setIds(readIds(userId));
    load();
    const events = [UPDATED_EVENT, "storage", "focus"];
    events.forEach((name) => window.addEventListener(name, load));
    return () => events.forEach((name) => window.removeEventListener(name, load));
  }, [userId]);
  return ids;
}
