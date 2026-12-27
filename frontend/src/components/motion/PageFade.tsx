import { useLocation } from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";
import { durations, easings, toCssEasing } from "@/lib/motion";
import { prefersReducedMotion } from "@/lib/utils";

/**
 * Fades each new page in. Only this area changes, so the top bar and the bottom menu keep moving
 * and keep their blurred background while pages switch.
 */
export function PageFade({ children, className }: { children: ReactNode; className?: string }) {
  const { pathname } = useLocation();
  const area = useRef<HTMLElement>(null);
  const shown = useRef(pathname);

  useEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    if (prefersReducedMotion()) return;
    // Opacity only: moving this area would pull the bars that are fixed inside it along.
    const fade = area.current?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: durations.slow, easing: toCssEasing(easings.enter) });
    return () => fade?.cancel();
  }, [pathname]);

  return <main ref={area} className={className}>{children}</main>;
}
