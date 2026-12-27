import { getAppPushStatus, leaveAppPush, resumeAppPush, turnOnAppPush } from "./app-push";
import { apiGet, apiPost } from "./auth-session";
import { isInApp } from "./native-app";

/** "blocked" can only be undone in the browser's own settings. */
export type PushStatus = "unsupported" | "blocked" | "off" | "on";

const WORKER = "/push-sw.js";
const TURNED_OFF_KEY = "reevibes_push_off";

const isSupported = (): boolean =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function getSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration(WORKER);
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function getPushStatus(): Promise<PushStatus> {
  if (isInApp()) return getAppPushStatus();
  if (!isSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && (await getSubscription()) ? "on" : "off";
}

function toBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const text = atob(base64Url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

/** Tells the store where this browser listens. Needs permission first. */
async function subscribe(): Promise<void> {
  const { publicKey } = await apiGet<{ publicKey: string }>("/api/push/key");
  const key = toBytes(publicKey);
  await navigator.serviceWorker.register(WORKER);
  const { pushManager } = await navigator.serviceWorker.ready;
  const known = await pushManager.getSubscription();
  const knownKey = known?.options.applicationServerKey;
  const isSameStore = knownKey ? new Uint8Array(knownKey).every((byte, index) => byte === key[index]) : false;
  if (known && !isSameStore) await known.unsubscribe();
  const subscription = known && isSameStore ? known : await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = subscription.toJSON();
  await apiPost("/api/push/subscriptions", { endpoint, p256dh: keys?.p256dh, auth: keys?.auth });
}

/** Call from a click: browsers ignore the question otherwise. */
export async function turnOnPush(): Promise<PushStatus> {
  if (isInApp()) return turnOnAppPush();
  if (!isSupported()) return "unsupported";
  const answer = await Notification.requestPermission();
  if (answer !== "granted") return answer === "denied" ? "blocked" : "off";
  await subscribe();
  localStorage.removeItem(TURNED_OFF_KEY);
  return "on";
}

export async function turnOffPush(): Promise<PushStatus> {
  localStorage.setItem(TURNED_OFF_KEY, "1");
  await leavePush();
  return "off";
}

/** On signing out: the next person on this device must not get this customer's messages. */
export async function leavePush(): Promise<void> {
  if (isInApp()) return leaveAppPush();
  if (!isSupported()) return;
  // The store forgets the address when the browser's push service reports it gone.
  await (await getSubscription())?.unsubscribe();
}

/** After signing in again, for people who allowed notifications before. */
export async function resumePush(): Promise<void> {
  if (isInApp()) return resumeAppPush();
  if (!isSupported() || Notification.permission !== "granted" || localStorage.getItem(TURNED_OFF_KEY)) return;
  await subscribe();
}
