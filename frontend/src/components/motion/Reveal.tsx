import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const ease = [0.2, 0.7, 0.2, 1] as const;

/**
 * Rises into place as it is scrolled into view. The browser does it from CSS alone, so on a slow
 * connection the content is readable before any script has arrived.
 */
export function FadeUp({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rise-in", className)}>{children}</div>;
}
