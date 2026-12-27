import { Check, Circle } from "@/components/icons";
import { PASSWORD_RULES } from "@/lib/password-rules";

interface PasswordChecklistProps {
  password: string;
}

/** Shows every rule from the first keystroke and ticks each one off, so the box is never empty. */
export function PasswordChecklist({ password }: PasswordChecklistProps) {
  if (!password) return null;

  return (
    <ul className="mt-3 p-3 bg-white/5 border border-white/10 rounded-xl space-y-1.5 text-left" aria-label="Password rules">
      {PASSWORD_RULES.map((rule) => {
        const isMet = rule.isMet(password);
        const Icon = isMet ? Check : Circle;
        return (
          <li
            key={rule.label}
            className={`text-[11px] flex items-center gap-2 ${isMet ? "text-emerald-500" : "text-muted-foreground"}`}
          >
            <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{rule.label}</span>
            <span className="sr-only">{isMet ? "(done)" : "(still needed)"}</span>
          </li>
        );
      })}
    </ul>
  );
}
