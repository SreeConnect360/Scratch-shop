import { getCaptchaToken } from "./captcha";
import { BACKEND_URL } from "./config";

/** Fired on `window` when the server rejects a stored session. */
export const SESSION_ENDED_EVENT = "reevibes-session-ended";

const CUSTOMER_KEY = "reevibes_session_token";
const ADMIN_KEY = "reevibes_admin_token";
const SESSION_HEADER = "x-reevibes-token";
const UNAUTHORIZED = 401;

export interface AuthSession {
  token: string;
  user: { userId: string; name: string; firstName: string; lastName: string; email: string };
}

export type EmailCodePurpose = "SIGNUP" | "FORGOT_PASSWORD";

export function isAdminPage(): boolean {
  return typeof window !== "undefined" && window.location.pathname.startsWith("/admin");
}

export function getCustomerToken(): string | null {
  return typeof window === "undefined" ? null : window.localStorage.getItem(CUSTOMER_KEY);
}

export function getAdminToken(): string | null {
  return typeof window === "undefined" ? null : window.sessionStorage.getItem(ADMIN_KEY);
}

/** Admin pages act as the admin; every other page acts as the signed-in customer. */
export function getActiveToken(): string | null {
  return isAdminPage() ? getAdminToken() : getCustomerToken();
}

export function setCustomerToken(token: string): void {
  window.localStorage.setItem(CUSTOMER_KEY, token);
}

/** Identifies the caller to the database's row level rules. */
export function supabaseSessionHeader(token: string | null = getActiveToken()): Record<string, string> {
  return token ? { [SESSION_HEADER]: token } : {};
}

/** Calls the backend as the current customer or admin. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getActiveToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${BACKEND_URL}${path}`, { ...init, headers });
  if (response.status === UNAUTHORIZED && token) dropToken(token);
  return response;
}

/** Returns the parsed reply; throws an Error with the server's message on failure. */
async function apiSend<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await apiFetch(path, {
      method,
      ...(body === undefined
        ? {}
        : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error("We couldn't reach the server. Please check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || "Something went wrong. Please try again.");
  return data as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return apiSend("GET", path);
}

export function apiPost<T>(path: string, body: unknown = {}): Promise<T> {
  return apiSend("POST", path, body);
}

export function apiPut<T>(path: string, body: unknown): Promise<T> {
  return apiSend("PUT", path, body);
}

export function signInWithPassword(email: string, password: string): Promise<AuthSession> {
  return apiPost("/api/auth/signin", { email, password });
}

export function signInWithGoogle(accessToken: string): Promise<AuthSession> {
  return apiPost("/api/auth/google", { accessToken });
}

/** Sign-in from the phone app: Google's own account list hands over a signed proof instead of an access token. */
export function signInWithGoogleProof(idToken: string): Promise<AuthSession> {
  return apiPost("/api/auth/google", { idToken });
}

export async function sendEmailCode(email: string, type: EmailCodePurpose): Promise<unknown> {
  return apiPost("/api/auth/send-otp", { email, type, captchaToken: await getCaptchaToken() });
}

export async function requestPasswordReset(email: string): Promise<unknown> {
  return apiPost("/api/auth/forgot-password", { email, captchaToken: await getCaptchaToken() });
}

/** Returns the one-time proof that signup, password reset and email change require. */
export async function verifyEmailCode(email: string, otp: string): Promise<string> {
  const reply = await apiPost<{ verificationToken: string }>("/api/auth/verify-otp", { email, otp });
  return reply.verificationToken;
}

export function createAccount(account: {
  name: string;
  email: string;
  password: string;
  verificationToken: string;
}): Promise<AuthSession> {
  return apiPost("/api/auth/signup", account);
}

export async function signInAdmin(email: string, password: string): Promise<void> {
  const session = await apiPost<AuthSession>("/api/auth/admin/signin", { email, password });
  window.sessionStorage.setItem(ADMIN_KEY, session.token);
}

export function endCustomerSession(): void {
  endSession(getCustomerToken(), () => window.localStorage.removeItem(CUSTOMER_KEY));
}

export function endAdminSession(): void {
  endSession(getAdminToken(), () => window.sessionStorage.removeItem(ADMIN_KEY));
}

/** Opens one of the backend's printable pages, which need the caller's session. */
export async function fetchDocumentUrl(url: string): Promise<string> {
  if (!url.startsWith("/")) return url;
  const response = await apiFetch(url);
  if (!response.ok) throw new Error("The document could not be loaded.");
  return URL.createObjectURL(new Blob([await response.text()], { type: "text/html" }));
}

function endSession(token: string | null, forget: () => void): void {
  forget();
  if (!token) return;
  fetch(`${BACKEND_URL}/api/auth/logout`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    keepalive: true,
  }).catch((error) => console.warn("The server could not be told about the sign-out:", error));
}

/** Forgets only the token that was rejected, not one from a newer sign-in. */
function dropToken(token: string): void {
  if (getCustomerToken() === token) window.localStorage.removeItem(CUSTOMER_KEY);
  if (getAdminToken() === token) window.sessionStorage.removeItem(ADMIN_KEY);
  window.dispatchEvent(new CustomEvent(SESSION_ENDED_EVENT));
}

/** For this site's own admin routes, which check the session with the backend. */
export function adminAuthHeader(): Record<string, string> {
  const token = getAdminToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
