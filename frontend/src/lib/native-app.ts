/** Talks to the ReeVibes phone app, which shows this website and adds Google sign-in, payments and notifications. */

interface AppChannel {
  postMessage: (message: string) => void;
}

declare global {
  interface Window {
    /** Added by the app before the page starts; browsers do not have it. */
    ReeVibesApp?: AppChannel;
    /** The phone's back button. True when it closed something, so the page stays. */
    __reevibesBack?: () => boolean;
    __reevibesAnswer?: (id: number, problem: string | null, value: unknown) => void;
  }
}

interface AppRequests {
  /** Google's proof of who signed in, or null when the account list was closed. */
  googleSignIn: { input: null; output: string | null };
  /** null when the customer closed the payment screen. */
  pay: { input: Record<string, unknown>; output: AppPayment | null };
  pushStatus: { input: null; output: AppPush };
  allowPush: { input: null; output: AppPush };
  share: { input: { title: string; text: string }; output: null };
  showDocument: { input: { title: string; html: string }; output: null };
}

export interface AppPayment {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface AppPush {
  isAllowed: boolean;
  /** Where this phone listens; missing while Firebase cannot be reached. */
  token: string | null;
}

interface Waiting {
  resolve: (value: never) => void;
  reject: (problem: Error) => void;
}

const waiting = new Map<number, Waiting>();
let lastId = 0;

export const isInApp = (): boolean => typeof window !== "undefined" && window.ReeVibesApp !== undefined;

function answer(id: number, problem: string | null, value: unknown): void {
  const request = waiting.get(id);
  if (!request) return;
  waiting.delete(id);
  if (problem) request.reject(new Error(problem));
  else request.resolve(value as never);
}

export function askApp<Name extends keyof AppRequests>(name: Name, input: AppRequests[Name]["input"]): Promise<AppRequests[Name]["output"]> {
  const channel = window.ReeVibesApp;
  if (!channel) return Promise.reject(new Error("This works in the ReeVibes app only."));
  window.__reevibesAnswer = answer;
  const id = ++lastId;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    channel.postMessage(JSON.stringify({ id, name, input }));
  });
}

/** For messages that need no answer. Older app versions ignore names they do not know. */
export function tellApp(name: "theme" | "tap", input: string | null = null): void {
  window.ReeVibesApp?.postMessage(JSON.stringify({ id: 0, name, input }));
}

const OPEN_WINDOW = '[role="dialog"]:not([data-state="closed"])';

/** Every window on the site closes with Escape, so the back button presses that key for the customer. */
function closeOpenWindow(): boolean {
  if (!document.querySelector(OPEN_WINDOW)) return false;
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  return true;
}

export function followBackButton(): () => void {
  if (!isInApp()) return () => {};
  window.__reevibesBack = closeOpenWindow;
  return () => {
    delete window.__reevibesBack;
  };
}

/** A light tick under the finger for every button and link in the app. */
export function followTaps(): () => void {
  if (!isInApp()) return () => {};
  const tick = ({ target }: MouseEvent) => {
    if (target instanceof Element && target.closest("button, a, [role=button], [role=radio], summary")) tellApp("tap");
  };
  document.addEventListener("click", tick, { passive: true });
  return () => document.removeEventListener("click", tick);
}
