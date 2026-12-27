import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Navigation } from "@/components/icons";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { fetchPincodeDetails, getCurrentLocation, reverseGeocodeCoordinates, type AddressDetails } from "@/lib/locationService";
import { INDIAN_STATES } from "@/lib/places";
import { addressProblem, type AddressDraft } from "@/lib/saved-address";
import { LabelledField } from "./LabelledField";
import { DIALOG, FIELD, PRIMARY, SECONDARY } from "./styles";

interface AddressDialogProps {
  title: string;
  start: AddressDraft;
  onSave: (draft: AddressDraft) => void;
  onClose: () => void;
}

const PINCODE_LENGTH = 6;

export function AddressDialog({ title, start, onSave, onClose }: AddressDialogProps) {
  const [draft, setDraft] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  const change = (key: keyof AddressDraft) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setDraft((known) => ({ ...known, [key]: event.target.value }));

  const fill = ({ city, district, state, pincode }: AddressDetails) =>
    setDraft((known) => ({ ...known, city: city || known.city, district: district || known.district, state: state || known.state, pincode: pincode || known.pincode }));

  const changePincode = async (typed: string) => {
    const pincode = typed.replace(/\D/g, "").slice(0, PINCODE_LENGTH);
    setDraft((known) => ({ ...known, pincode }));
    if (pincode.length < PINCODE_LENGTH) return;
    const details = await fetchPincodeDetails(pincode).catch((error) => {
      console.warn("The pincode could not be looked up:", error);
      return null;
    });
    if (details) fill({ ...details, pincode });
  };

  const locate = async () => {
    setIsLocating(true);
    try {
      const { latitude, longitude } = await getCurrentLocation();
      fill(await reverseGeocodeCoordinates(latitude, longitude));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Your location could not be found. Please type the address.");
    } finally {
      setIsLocating(false);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const found = addressProblem(draft);
    setProblem(found);
    if (!found) onSave(draft);
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className={DIALOG}>
        <div>
          <DialogTitle className="font-serif text-xl">{title}</DialogTitle>
          <DialogDescription className="mt-1 text-sm">The city and state fill in from your pincode.</DialogDescription>
        </div>
        <form onSubmit={submit} noValidate className="space-y-4">
          <button type="button" onClick={() => void locate()} disabled={isLocating} className={`${SECONDARY} w-full`}>
            {isLocating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Navigation className="h-4 w-4" />}
            {isLocating ? "Finding your location" : "Use my location"}
          </button>
          <div className="grid gap-4 sm:grid-cols-2">
            <LabelledField label="Full name"><input autoComplete="name" value={draft.name} onChange={change("name")} className={FIELD} /></LabelledField>
            <LabelledField label="Phone"><input type="tel" autoComplete="tel" value={draft.phone} onChange={change("phone")} className={FIELD} /></LabelledField>
          </div>
          <LabelledField label="House, street and area">
            <textarea rows={2} autoComplete="street-address" value={draft.street} onChange={change("street")} className={FIELD} />
          </LabelledField>
          <div className="grid gap-4 sm:grid-cols-2">
            <LabelledField label="Pincode"><input inputMode="numeric" autoComplete="postal-code" value={draft.pincode} onChange={(event) => void changePincode(event.target.value)} className={FIELD} /></LabelledField>
            <LabelledField label="City or town"><input autoComplete="address-level2" value={draft.city} onChange={change("city")} className={FIELD} /></LabelledField>
            <LabelledField label="District" isOptional><input value={draft.district} onChange={change("district")} className={FIELD} /></LabelledField>
            <LabelledField label="State">
              <select autoComplete="address-level1" value={draft.state} onChange={change("state")} className={FIELD}>
                <option value="">Choose a state</option>
                {[...new Set([draft.state, ...INDIAN_STATES])].filter(Boolean).map((state) => <option key={state}>{state}</option>)}
              </select>
            </LabelledField>
          </div>
          {problem && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{problem}</p>}
          <button type="submit" className={`${PRIMARY} w-full`}>Save address</button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
