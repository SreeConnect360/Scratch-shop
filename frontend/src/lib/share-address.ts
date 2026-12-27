export const SITE_ADDRESS = "https://reevibes.com";

/** The public address of a shop page. Links that leave the shop are returned as they are. */
export function getShareAddress(href: string, origin = window.location.origin): string {
  const address = new URL(href, origin);
  return address.origin === origin ? `${SITE_ADDRESS}${address.pathname}${address.search}` : address.href;
}
