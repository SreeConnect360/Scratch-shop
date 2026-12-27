import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/** False for the first drawing, which must match what the server sent, and true right after it. */
export function useInBrowser(): boolean {
  return useSyncExternalStore(noSubscription, () => true, () => false);
}
