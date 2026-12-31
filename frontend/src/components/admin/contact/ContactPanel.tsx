import { useEffect, useState } from "react";
import { AdminCard } from "@/components/layout/AdminCommon";
import { contactProblem, fetchStoreContact, saveStoreContact, type StoreContact } from "@/lib/contact";
import { AdminField, FIELD_CLASS, TEXTAREA_CLASS } from "../AdminField";
import { ActionButton, useAction } from "../fulfillment/shared";

/** How shoppers reach the store. One save changes the footer, the help pages and the app. */
export function ContactPanel({ onSaved }: { onSaved: (contact: StoreContact) => void }) {
  const [saved, setSaved] = useState<StoreContact | null>(null);
  const [form, setForm] = useState<StoreContact | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const { busy, run } = useAction();

  const load = async () => {
    setHasFailed(false);
    const found = await fetchStoreContact();
    setSaved(found);
    setForm(found);
    setHasFailed(!found);
  };
  useEffect(() => void load(), []);

  if (!form || !saved) {
    return (
      <AdminCard className="space-y-4 text-center">
        <p role="status" className="text-sm text-muted-foreground">{hasFailed ? "The contact details could not be loaded." : "Loading the contact details…"}</p>
        {hasFailed && <ActionButton onClick={() => void load()}>Try again</ActionButton>}
      </AdminCard>
    );
  }

  const problem = contactProblem(form);
  const isChanged = JSON.stringify(form) !== JSON.stringify(saved);
  const change = (field: keyof StoreContact) => (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value });

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const next: StoreContact = { email: form.email.trim(), phone: form.phone.trim(), address: form.address.trim() };
    void run("save", () => saveStoreContact(next), () => {
      setSaved(next);
      setForm(next);
      onSaved(next);
      return "Saved. The website and the app show the new details.";
    });
  };

  return (
    <AdminCard className="max-w-2xl">
      <form onSubmit={save} noValidate className="space-y-5">
        <p className="max-w-prose text-sm text-muted-foreground">Shown in the footer, on the contact and policy pages, and in the app. An empty phone or address is hidden.</p>
        <AdminField label="Email"><input type="email" autoComplete="off" value={form.email} onChange={change("email")} className={FIELD_CLASS} /></AdminField>
        <AdminField label="Phone" hint="Leave empty to hide it."><input type="tel" autoComplete="off" value={form.phone} onChange={change("phone")} className={FIELD_CLASS} /></AdminField>
        <AdminField label="Address" hint="Leave empty to hide it."><textarea rows={3} autoComplete="off" value={form.address} onChange={change("address")} className={TEXTAREA_CLASS} /></AdminField>
        {problem && isChanged && <p role="alert" className="text-sm text-rose-500">{problem}</p>}
        <ActionButton type="submit" variant="accent" isBusy={busy === "save"} disabled={!isChanged || Boolean(problem)}>Save contact details</ActionButton>
      </form>
    </AdminCard>
  );
}
