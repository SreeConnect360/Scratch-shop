import { useCallback, type ForwardedRef, type RefCallback } from "react";
import { growFromPress } from "@/lib/motion-actions";

/** Passes the element on and lets the window grow out of the button that opened it. */
export function useGrowingRef<T extends HTMLElement>(outer: ForwardedRef<T>): RefCallback<T> {
  return useCallback(
    (element: T | null) => {
      growFromPress(element);
      if (typeof outer === "function") outer(element);
      else if (outer) outer.current = element;
    },
    [outer],
  );
}
