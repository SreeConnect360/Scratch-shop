import type { ReactNode } from "react";

interface LabelledFieldProps {
  label: string;
  isOptional?: boolean;
  children: ReactNode;
}

export function LabelledField({ label, isOptional, children }: LabelledFieldProps) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold text-foreground">{label}{isOptional && <span className="font-normal text-muted-foreground"> (optional)</span>}</span>
      {children}
    </label>
  );
}
