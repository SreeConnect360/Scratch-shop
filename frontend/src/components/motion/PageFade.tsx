import { useLocation } from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";
import { easings, toCssEasing } from "@/lib/motion";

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
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    area.current?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 320, easing: toCssEasing(easings.enter) });
  }, [pathname]);

  return <main ref={area} className={className}>{children}</main>;
}
