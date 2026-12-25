import { BACKEND_URL } from "./config";

/** Returns an error response unless the request carries a live admin session. */
export async function rejectUnlessAdmin(request: Request): Promise<Response | null> {
  const authorization = request.headers.get("Authorization");
  if (!authorization) return refuse(401, "Please sign in as an admin.");
  try {
    const reply = await fetch(`${BACKEND_URL}/api/auth/me`, { headers: { Authorization: authorization } });
    const caller = reply.ok ? await reply.json() : null;
    return caller?.admin === true ? null : refuse(403, "Admin access is required.");
  } catch (error) {
    console.error("Could not check the admin session:", error);
    return refuse(503, "The sign-in service is unavailable. Please try again.");
  }
}

function refuse(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), { status, headers: { "Content-Type": "application/json" } });
}
