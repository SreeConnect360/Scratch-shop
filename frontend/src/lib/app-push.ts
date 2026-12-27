import { apiPost } from "./auth-session";
import type { PushStatus } from "./browser-push";
import { askApp, type AppPush } from "./native-app";

/** Remembered so that signing out can tell the store at once, while the session still counts. */
const TOKEN_KEY = "reevibes_app_push";
const TURNED_OFF_KEY = "reevibes_push_off";

async function register({ isAllowed, token }: AppPush): Promise<PushStatus> {
  if (!isAllowed) return "off";
  if (!token) throw new Error("This phone could not be registered for notifications.");
  await apiPost("/api/push/devices", { token });
  localStorage.setItem(TOKEN_KEY, token);
  return "on";
}

export async function getAppPushStatus(): Promise<PushStatus> {
  const { isAllowed } = await askApp("pushStatus", null);
  return isAllowed && !localStorage.getItem(TURNED_OFF_KEY) ? "on" : "off";
}

/** The app asks, or opens the phone's settings when the question was refused before. */
export async function turnOnAppPush(): Promise<PushStatus> {
  const status = await register(await askApp("allowPush", null));
  if (status === "on") localStorage.removeItem(TURNED_OFF_KEY);
  return status;
}

export async function leaveAppPush(): Promise<void> {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  localStorage.removeItem(TOKEN_KEY);
  await apiPost("/api/push/devices/forget", { token });
}

export async function resumeAppPush(): Promise<void> {
  if (localStorage.getItem(TURNED_OFF_KEY)) return;
  await register(await askApp("pushStatus", null));
}
