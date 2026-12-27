import type { ReactNode } from "react";

export const FIELD_CLASS =
  "min-h-11 w-full rounded-lg border border-foreground/15 bg-surface px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-accent aria-[invalid=true]:border-rose-500";
export const TEXTAREA_CLASS = `${FIELD_CLASS} py-2.5 leading-relaxed`;
export const ICON_BUTTON_CLASS =
  "inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground disabled:pointer-events-none disabled:opacity-25";

interface AdminFieldProps {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function AdminField({ label, hint, error, children }: AdminFieldProps) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-medium text-foreground">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="motion-rise block text-xs text-rose-500">{error}</span>
      ) : (
        hint && <span className="block text-xs text-muted-foreground">{hint}</span>
      )}
    </label>
  );
}
