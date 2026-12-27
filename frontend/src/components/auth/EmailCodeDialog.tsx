import { growFromPress } from "@/lib/motion-actions";
import { CheckCircle2, X } from "@/components/icons";
import { useEffect, type FormEvent } from "react";
import { FormProblem } from "./AuthFields";

const CODE_LENGTH = 6;

type Props = {
  email: string;
  code: string;
  onCodeChange: (code: string) => void;
  isVerified: boolean;
  isChecking: boolean;
  isSending: boolean;
  problem: string;
  secondsUntilResend: number;
  onSubmit: (event: FormEvent) => void;
  onResend: () => void;
  onClose: () => void;
};

/** Asks for the 6-digit code sent by email. Used when registering and when recovering a password. */
export function EmailCodeDialog(props: Props) {
  const { email, code, onCodeChange, isVerified, isChecking, isSending, problem, secondsUntilResend } = props;
  const { onSubmit, onResend, onClose } = props;

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4 motion-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="email-code-title"
        className="w-full max-w-sm space-y-5 rounded-3xl border border-white/10 bg-background p-6 motion-window sm:p-8"
        ref={growFromPress}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="email-code-title" className="font-serif text-2xl">
            Check your email
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Enter the {CODE_LENGTH}-digit code we sent to <span className="break-all font-semibold text-foreground">{email}</span>.
        </p>

        {isVerified ? (
          <p role="status" className="flex items-center justify-center gap-2 py-4 text-sm font-semibold text-emerald-500">
            <CheckCircle2 className="h-5 w-5" /> Email verified
          </p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-5">
            <input
              autoFocus
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label="Verification code"
              maxLength={CODE_LENGTH}
              placeholder="000000"
              value={code}
              disabled={isChecking}
              onChange={(event) => onCodeChange(event.target.value.replace(/\D/g, ""))}
              className="auth-input px-4 text-center text-2xl tracking-[0.4em] [font-variant-numeric:tabular-nums]"
              required
            />
            <FormProblem message={problem || null} />
            <button type="submit" disabled={isChecking || code.length !== CODE_LENGTH} className="gold-btn w-full">
              {isChecking ? "Checking…" : "Verify code"}
            </button>
            <button
              type="button"
              onClick={onResend}
              disabled={secondsUntilResend > 0 || isSending}
              className="min-h-11 w-full cursor-pointer text-sm font-semibold text-muted-foreground transition-colors hover:text-accent disabled:cursor-default disabled:hover:text-muted-foreground"
            >
              {isSending ? "Sending…" : secondsUntilResend > 0 ? `Send again in ${secondsUntilResend}s` : "Send a new code"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
