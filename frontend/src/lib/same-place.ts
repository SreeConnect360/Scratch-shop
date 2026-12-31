/**
 * Netlify puts the old search params back onto a redirect that has none: `/search?q=red` is sent to `/search/red?q=red`,
 * which would be sent to `/search/red` again, forever. When an answer only wants to drop the params of the address that
 * was asked for, this gives the address to answer instead. Null for every other answer.
 */
export function getSamePlace(asked: string, response: Response): string | null {
  const target = response.headers.get("location");
  if (response.status < 300 || response.status > 399 || !target) return null;
  const from = new URL(asked);
  const to = new URL(target, from);
  return to.origin === from.origin && to.pathname === from.pathname && from.search !== "" && to.search === "" ? to.href : null;
}
