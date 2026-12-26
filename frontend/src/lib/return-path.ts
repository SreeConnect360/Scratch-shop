/** Remembers the last shop page, so signing in brings people back to it instead of the homepage. */
const RETURN_PATH_KEY = "reevibes:return-path";
const AUTH_PAGES = ["/login", "/register", "/forgot-password"];

const isAuthPage = (path: string) => AUTH_PAGES.some((page) => path === page || path.startsWith(`${page}?`));

/** Only addresses on this site: "//evil.com" and "https://…" are refused. */
export const isSafeReturnPath = (path: string | null): path is string =>
  path !== null && /^\/(?![/\\])/.test(path) && !isAuthPage(path);

export function rememberReturnPath(path: string): void {
  if (!isSafeReturnPath(path)) return;
  try {
    window.sessionStorage.setItem(RETURN_PATH_KEY, path);
  } catch {
    // Storage can be blocked in private windows; signing in then opens the homepage.
  }
}

export function getReturnPath(): string {
  try {
    const path = window.sessionStorage.getItem(RETURN_PATH_KEY);
    return isSafeReturnPath(path) ? path : "/";
  } catch {
    return "/";
  }
}
