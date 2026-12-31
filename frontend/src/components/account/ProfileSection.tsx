import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { LogOut } from "@/components/icons";
import type { PlatformUser } from "@/lib/data";
import { confirmSignOut } from "@/lib/confirm";
import { onlyLetters } from "@/lib/names";
import { splitPhone } from "@/lib/phone";
import { COUNTRIES, DIALING_CODES } from "@/lib/places";
import { usePortal, type PortalUser } from "@/lib/portal-state";
import { ConfirmDialog } from "./ConfirmDialog";
import { EmailDialog } from "./EmailDialog";
import { LabelledField } from "./LabelledField";
import { CARD, FIELD, PRIMARY, SECONDARY } from "./styles";

const CONFIRM_WORD = "DELETE";

const readForm = (user: PortalUser) => {
  const { code, number } = splitPhone(user.phone, DIALING_CODES);
  return { firstName: user.firstName ?? "", lastName: user.lastName ?? "", gender: user.gender ?? "", dob: user.dob ?? "", country: user.country || "India", code, number };
};

export function ProfileSection({ user }: { user: PortalUser }) {
  const { updateUser, deleteUser, signOut } = usePortal();
  const navigate = useNavigate();
  const [form, setForm] = useState(() => readForm(user));
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [open, setOpen] = useState<"email" | "delete" | null>(null);
  const [typed, setTyped] = useState("");
  const saved = readForm(user);
  const isChanged = (Object.keys(form) as (keyof typeof form)[]).some((key) => form[key] !== saved[key]);
  const change = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [key]: event.target.value });

  /** Letters of any language, spaces, and the marks real names have. */
  const changeName = (key: "firstName" | "lastName") => (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: onlyLetters(event.target.value) });

  const leave = async () => {
    if (!(await confirmSignOut())) return;
    signOut();
    void navigate({ to: "/" });
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const digits = DIALING_CODES.find(({ code }) => code === form.code)?.digits;
    if (!form.firstName.trim()) return setProblem("Enter your first name.");
    if (form.number && digits && form.number.length !== digits) return setProblem(`Enter all ${digits} digits of your phone number.`);
    setProblem(null);
    setIsSaving(true);
    try {
      const { code, number, gender, ...details } = form;
      await updateUser(user.id, { ...details, firstName: details.firstName.trim(), lastName: details.lastName.trim(), gender: gender as PlatformUser["gender"], phone: number ? `${code} ${number}` : "" });
      toast.success("Your details are saved.");
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Your details could not be saved. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const removeAccount = async () => {
    setIsSaving(true);
    try {
      await deleteUser(user.id);
      toast.success("Your account is deleted.");
      void navigate({ to: "/" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The account could not be deleted. Please try again.");
      setIsSaving(false);
    }
  };

  return (
    <>
      <form onSubmit={save} noValidate className={`${CARD} space-y-5 p-5 sm:p-6`}>
        <div className="grid gap-5 sm:grid-cols-2">
          <LabelledField label="First name"><input autoComplete="given-name" value={form.firstName} onChange={changeName("firstName")} className={FIELD} /></LabelledField>
          <LabelledField label="Last name" isOptional><input autoComplete="family-name" value={form.lastName} onChange={changeName("lastName")} className={FIELD} /></LabelledField>
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-foreground">Email</p>
            <p className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-foreground/10 pl-4 text-sm text-muted-foreground">
              <span className="truncate">{user.email}</span>
              <button type="button" onClick={() => setOpen("email")} className="min-h-11 shrink-0 cursor-pointer px-4 font-semibold text-accent hover:underline">Change</button>
            </p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="profile-phone" className="text-sm font-semibold text-foreground">Phone</label>
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2">
              <select aria-label="Country code" value={form.code} onChange={change("code")} className={`${FIELD} px-3`}>
                {[...new Set(DIALING_CODES.map(({ code }) => code))].map((code) => <option key={code}>{code}</option>)}
              </select>
              <input id="profile-phone" type="tel" autoComplete="tel-national" value={form.number} onChange={(event) => setForm({ ...form, number: event.target.value.replace(/\D/g, "") })} className={FIELD} />
            </div>
          </div>
          <LabelledField label="Birthday" isOptional><input type="date" autoComplete="bday" value={form.dob} onChange={change("dob")} className={FIELD} /></LabelledField>
          <LabelledField label="Gender" isOptional>
            <select value={form.gender} onChange={change("gender")} className={FIELD}>
              <option value="">Not given</option>
              <option>Female</option>
              <option>Male</option>
              <option>Other</option>
            </select>
          </LabelledField>
          <LabelledField label="Country">
            <select autoComplete="country-name" value={form.country} onChange={change("country")} className={FIELD}>
              {[...new Set([form.country, ...COUNTRIES])].map((country) => <option key={country}>{country}</option>)}
            </select>
          </LabelledField>
        </div>
        {problem && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{problem}</p>}
        <button type="submit" disabled={!isChanged || isSaving} className={PRIMARY}>{isSaving ? "Saving" : "Save changes"}</button>
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void leave()} className={SECONDARY}><LogOut className="h-4 w-4" /> Sign out</button>
        <button type="button" onClick={() => { setTyped(""); setOpen("delete"); }} className="min-h-11 cursor-pointer px-3 text-sm text-muted-foreground underline-offset-4 hover:text-rose-500 hover:underline">Delete account</button>
      </div>
      {open === "email" && <EmailDialog current={user.email} onChanged={(email) => updateUser(user.id, { email }).catch((error) => console.error("The new email could not be shown:", error))} onClose={() => setOpen(null)} />}
      {open === "delete" && (
        <ConfirmDialog
          title="Delete your account?"
          text="This removes your profile, addresses, wishlist, bag and wallet balance. It cannot be undone."
          confirm="Delete account"
          isBusy={isSaving}
          isBlocked={typed.trim() !== CONFIRM_WORD}
          onConfirm={() => void removeAccount()}
          onClose={() => setOpen(null)}
        >
          <LabelledField label={`Type ${CONFIRM_WORD} to confirm`}><input autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} className={FIELD} /></LabelledField>
        </ConfirmDialog>
      )}
    </>
  );
}
