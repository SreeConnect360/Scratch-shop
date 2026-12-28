/** Browser protections for the pages the server draws. Built files get the same ones from netlify.toml. */
const PROTECTIONS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; upgrade-insecure-requests",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(self)",
};

/** Admin pages are not kept in caches and not listed by search engines. */
const ADMIN_ONLY: Record<string, string> = {
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "no-store",
};

const isAdminPath = (path: string): boolean => path === "/admin" || path.startsWith("/admin/");

export function withSecurityHeaders(response: Response, url: string): Response {
  const headers = new Headers(response.headers);
  const { pathname, hostname } = new URL(url);
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
  const wanted = { ...PROTECTIONS, ...(isAdminPath(pathname) ? ADMIN_ONLY : {}) };
  for (const [name, value] of Object.entries(wanted)) {
    // The local test address has no https to move to.
    if (isLocal && name === "Strict-Transport-Security") continue;
    headers.set(name, isLocal ? value.replace("; upgrade-insecure-requests", "") : value);
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
