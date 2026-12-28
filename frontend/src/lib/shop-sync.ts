/** Written after a real change, so other tabs know to load it. */
export const LAST_CHANGE_KEY = "reevibes_last_sync";

/**
 * Tabs share one saved copy but not one view of it: an admin tab keeps every order, a shop tab only its own.
 * So a tab must never reload because another one rewrote the copy, or the two answer each other forever.
 */
export const isChangeNotice = (storageKey: string | null): boolean => storageKey === LAST_CHANGE_KEY;

interface Clock {
  now: () => number;
  later: (run: () => void, ms: number) => unknown;
}

const REAL_CLOCK: Clock = { now: () => Date.now(), later: (run, ms) => setTimeout(run, ms) };

/** Runs at once, then at most once per period. Calls in between share one run at the end of it. */
export function atMostEvery(periodMs: number, run: () => void, clock: Clock = REAL_CLOCK): () => void {
  let lastRun = Number.NEGATIVE_INFINITY;
  let isWaiting = false;
  const start = () => {
    isWaiting = false;
    lastRun = clock.now();
    run();
  };
  return () => {
    if (isWaiting) return;
    const wait = lastRun + periodMs - clock.now();
    if (wait <= 0) {
      start();
      return;
    }
    isWaiting = true;
    clock.later(start, wait);
  };
}
