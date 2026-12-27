import { motion } from "framer-motion";
import { useState, type ReactNode } from "react";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { springs } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { AdminButton } from "@/components/layout/AdminCommon";
import type { OrderItem } from "@/lib/fulfillment";
import { describeSizes } from "./fulfillment-view";

/** Runs one server action at a time and always says how it ended. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);

  const run = async <T,>(key: string, action: () => Promise<T>, onSuccess?: (result: T) => string | void): Promise<boolean> => {
    if (busy) return false;
    setBusy(key);
    try {
      const message = onSuccess?.(await action());
      if (message) toast.success(message);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong. Please try again.", { duration: 10_000 });
      return false;
    } finally {
      setBusy(null);
    }
  };

  return { busy, run };
}

interface ActionButtonProps {
  children: ReactNode;
  onClick?: () => void;
  isBusy?: boolean;
  disabled?: boolean;
  variant?: "accent" | "outline" | "ghost" | "danger";
  type?: "button" | "submit";
}

export function ActionButton({ children, onClick, isBusy = false, disabled = false, variant = "outline", type = "button" }: ActionButtonProps) {
  return (
    <AdminButton
      type={type}
      variant={variant === "danger" ? "outline" : variant}
      onClick={onClick}
      disabled={disabled || isBusy}
      aria-busy={isBusy}
      className={cn(
        "inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:pointer-events-none",
        variant === "danger" && "border-rose-500/50 text-rose-500 hover:border-rose-500 hover:bg-rose-500/10",
      )}
    >
      {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
      {children}
    </AdminButton>
  );
}

interface StageTabsProps<T extends string> {
  label: string;
  stages: readonly { id: T; label: string }[];
  counts: Record<T, number>;
  active: T;
  onSelect: (id: T) => void;
}

export function StageTabs<T extends string>({ label, stages, counts, active, onSelect }: StageTabsProps<T>) {
  return (
    <motion.nav layoutScroll aria-label={label} className="no-scrollbar flex gap-1 overflow-x-auto border-b border-border-subtle">
      {stages.map((stage) => (
        <button
          key={stage.id}
          type="button"
          aria-current={stage.id === active ? "true" : undefined}
          onClick={() => onSelect(stage.id)}
          className={cn(
            "relative min-h-11 shrink-0 cursor-pointer px-4 text-sm font-medium transition-colors",
            stage.id === active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {stage.id === active && <motion.span layoutId={`stage-${label}`} aria-hidden="true" transition={springs.smooth} className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-accent" />}
          {stage.label} <span className="ml-1 tabular-nums text-muted-foreground">{counts[stage.id]}</span>
        </button>
      ))}
    </motion.nav>
  );
}

interface SearchBoxProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function SearchBox({ label, value, onChange }: SearchBoxProps) {
  return (
    <label className="flex min-h-10 w-full items-center gap-2 rounded-lg border border-foreground/15 bg-surface px-3 focus-within:border-accent sm:w-80">
      <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <input
        type="search"
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
      />
    </label>
  );
}

export function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-foreground">{children}</dd>
    </div>
  );
}

export function ItemLine({ item }: { item: OrderItem }) {
  return (
    <li className="flex items-center gap-3 py-2">
      {item.image && <img src={item.image} alt="" width={40} height={52} loading="lazy" className="h-13 w-10 shrink-0 rounded object-cover" />}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-foreground">{item.name}</p>
        <p className="text-xs text-muted-foreground">Size {describeSizes(item)}</p>
      </div>
      <span className="text-sm tabular-nums text-foreground">{typeof item.price === "number" ? `₹${item.price.toLocaleString("en-IN")}` : item.price}</span>
    </li>
  );
}
