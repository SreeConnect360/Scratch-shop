import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { apiFetch, sendEmailCode, verifyEmailCode } from "@/lib/auth-session";
import { LabelledField } from "./LabelledField";
import { DIALOG, FIELD, PRIMARY } from "./styles";

interface EmailDialogProps {
  current: string;
  onChanged: (email: string) => Promise<void>;
  onClose: () => void;
}

export function EmailDialog({ current, onChanged, onClose }: EmailDialogProps) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [isCodeSent, setIsCodeSent] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const next = async () => {
    const wanted = email.trim().toLowerCase();
    if (!isCodeSent) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(wanted)) throw new Error("Enter a full email address.");
      if (wanted === current.toLowerCase()) throw new Error("This is already your email.");
      await sendEmailCode(wanted, "SIGNUP");
      setIsCodeSent(true);
      return;
    }
    const verificationToken = await verifyEmailCode(wanted, code.trim());
    const response = await apiFetch("/api/customers/change-email", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newEmail: wanted, verificationToken }),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => null))?.message || "Your email could not be changed.");
    await onChanged(wanted);
    toast.success("Your email is changed.");
    onClose();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsBusy(true);
    setProblem(null);
    try {
      await next();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Your email could not be changed.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && !isBusy && onClose()}>
      <DialogContent className={DIALOG}>
        <div>
          <DialogTitle className="font-serif text-xl">Change your email</DialogTitle>
          <DialogDescription className="mt-1 text-sm">{isCodeSent ? `We sent a code to ${email.trim()}.` : `You now sign in with ${current}.`}</DialogDescription>
        </div>
        <form onSubmit={submit} noValidate className="space-y-4">
          {isCodeSent ? (
            <LabelledField label="Code from the email"><input key="code" autoFocus inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} className={FIELD} /></LabelledField>
          ) : (
            <LabelledField label="New email"><input key="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={FIELD} /></LabelledField>
          )}
          {problem && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{problem}</p>}
          <button type="submit" disabled={isBusy} className={`${PRIMARY} w-full`}>{isCodeSent ? "Change email" : "Send code"}</button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
