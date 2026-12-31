import { Circle } from "@/components/icons";
import { PASSWORD_RULES } from "@/lib/password-rules";

interface PasswordChecklistProps {
  password: string;
}

/** What the password still needs. A rule leaves when it is met, and the box with the last one. */
export function PasswordChecklist({ password }: PasswordChecklistProps) {
  const missing = password ? PASSWORD_RULES.filter((rule) => !rule.isMet(password)) : [];
  if (missing.length === 0) return null;

  return (
    <ul className="mt-3 p-3 bg-white/5 border border-white/10 rounded-xl space-y-1.5 text-left" aria-label="Your password still needs" aria-live="polite">
      {missing.map(({ label }) => (
        <li key={label} className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <Circle className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}
