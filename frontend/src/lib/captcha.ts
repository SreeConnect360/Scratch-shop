/**
 * Cloudflare Turnstile for the forms that send an email. It works unseen, and only asks for a click when it is
 * unsure about a visitor. Without VITE_TURNSTILE_SITE_KEY it is off.
 */
const SITE_KEY: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY;
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const PATIENCE_MS = 60_000;

interface Turnstile {
  render: (box: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
}

let script: Promise<Turnstile> | null = null;

function loadTurnstile(): Promise<Turnstile> {
  script ??= new Promise<Turnstile>((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = SCRIPT;
    tag.async = true;
    tag.onload = () => resolve((window as unknown as { turnstile: Turnstile }).turnstile);
    tag.onerror = () => {
      script = null;
      reject(new Error("The security check could not be loaded. Please check your connection and try again."));
    };
    document.head.append(tag);
  });
  return script;
}

/** A fresh single-use proof for one request, or undefined while the check is off. */
export async function getCaptchaToken(): Promise<string | undefined> {
  if (!SITE_KEY) return undefined;
  const turnstile = await loadTurnstile();
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:9999";
  document.body.append(box);
  let id: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new Error("The security check did not finish. Please try again."));
      timer = setTimeout(fail, PATIENCE_MS);
      id = turnstile.render(box, {
        sitekey: SITE_KEY,
        appearance: "interaction-only",
        callback: resolve,
        "error-callback": fail,
        "expired-callback": fail,
      });
    });
  } finally {
    clearTimeout(timer);
    if (id) turnstile.remove(id);
    box.remove();
  }
}
