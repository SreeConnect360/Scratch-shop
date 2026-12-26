const OWN_HOSTS = ["reevibes.com", "www.reevibes.com"];
const PLAIN_CATALOGUE = "/categories";

const DESTINATION_BY_TILE: Record<string, string> = {
  women: "/categories/women",
  men: "/categories/men",
  unisex: "/categories/unisex",
  "new arrivals": "/new-arrivals",
  new: "/new-arrivals",
  trending: "/trending",
  collections: "/collections",
  "best sellers": "/bestsellers",
  bestsellers: "/bestsellers",
};

/** Admins paste full reevibes.com addresses; inside the shop they are ordinary paths. */
export function toShopPath(url: string | undefined): string {
  const clean = (url ?? "").trim();
  if (!clean || clean === "/shop") return PLAIN_CATALOGUE;
  try {
    const parsed = new URL(clean);
    if (OWN_HOSTS.includes(parsed.hostname)) return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    // Not a full address, so it is already a path.
  }
  return clean;
}

/** A tile left on the plain catalogue address opens the section it is named after. */
export function getCategoryTilePath(name: string | undefined, redirectUrl: string | undefined): string {
  const path = toShopPath(redirectUrl);
  if (path !== PLAIN_CATALOGUE) return path;
  return DESTINATION_BY_TILE[(name ?? "").trim().toLowerCase()] ?? path;
}
