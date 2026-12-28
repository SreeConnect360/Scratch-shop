import { AlertCircle, Eye, EyeOff, type ShopIcon } from "@/components/icons";
import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> & {
  label: string;
  icon: ShopIcon;
  onChange: (value: string) => void;
  problem?: string | null;
  /** Control placed inside the field, at its end. */
  end?: ReactNode;
};

export function AuthField({ label, icon: Icon, onChange, problem, end, className, ...input }: FieldProps) {
  const id = useId();
  const problemId = `${id}-problem`;

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <div className="group relative">
        <Icon
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors duration-200 group-focus-within:text-accent"
        />
        <input
          {...input}
          id={id}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? problemId : undefined}
          className={cn("auth-input", end && "pr-28", className)}
        />
        {end && <div className="absolute inset-y-0 right-1.5 flex items-center">{end}</div>}
      </div>
      {problem && (
        <p id={problemId} className="motion-rise flex items-center gap-1.5 text-sm text-rose-500">
          <AlertCircle className="h-4 w-4 shrink-0" /> {problem}
        </p>
      )}
    </div>
  );
}

export function PasswordField(props: Omit<FieldProps, "type" | "end">) {
  const [isVisible, setIsVisible] = useState(false);
  const Icon = isVisible ? EyeOff : Eye;

  return (
    <AuthField
      {...props}
      className="pr-14"
      type={isVisible ? "text" : "password"}
      end={
        <button
          type="button"
          onClick={() => setIsVisible(!isVisible)}
          aria-label={isVisible ? "Hide password" : "Show password"}
          aria-pressed={isVisible}
          className="flex h-10 w-11 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
        >
          <Icon className="h-4 w-4" />
        </button>
      }
    />
  );
}

export function FormProblem({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 motion-shake"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {message}
    </p>
  );
}

/** The quickest way in, so it stands above the email form. */
export function GoogleButton({ isLoading, problem, onClick }: { isLoading: boolean; problem: string | null; onClick: () => void }) {
  return (
    <div className="space-y-5">
      <button type="button" onClick={onClick} disabled={isLoading} className="outline-btn w-full normal-case tracking-normal">
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
        </svg>
        {isLoading ? "Signing in…" : "Continue with Google"}
      </button>
      <FormProblem message={problem} />
      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or use your email
        <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}
