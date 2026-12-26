import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { confirmOrder, getShipmentDraft, type AdminOrder, type Parcel, type SavedRecord, type ShipmentDraft, type ShippingAddress } from "@/lib/fulfillment";
import { formatRupees, summarizeItems } from "./fulfillment-view";
import { ActionButton, useAction } from "./shared";

interface ConfirmOrderDialogProps {
  order: AdminOrder;
  onClose: () => void;
  onSaved: (saved: SavedRecord) => void;
}

const ADDRESS_FIELDS: readonly { key: keyof ShippingAddress; label: string; wide?: boolean; pattern?: string; hint?: string }[] = [
  { key: "name", label: "Customer name" },
  { key: "phone", label: "Mobile number", pattern: "[6-9][0-9]{9}", hint: "10 digits, without +91" },
  { key: "street", label: "House, street and area", wide: true },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "pincode", label: "PIN code", pattern: "[1-9][0-9]{5}", hint: "6 digits" },
];

const PARCEL_FIELDS: readonly { key: keyof Parcel; label: string }[] = [
  { key: "weight", label: "Weight (kg)" },
  { key: "length", label: "Length (cm)" },
  { key: "breadth", label: "Width (cm)" },
  { key: "height", label: "Height (cm)" },
];

const INPUT_CLASS = "mt-1 min-h-10 w-full rounded-lg border border-foreground/15 bg-surface px-3 text-sm text-foreground outline-none focus:border-accent invalid:border-rose-500";

export function ConfirmOrderDialog({ order, onClose, onSaved }: ConfirmOrderDialogProps) {
  const [draft, setDraft] = useState<ShipmentDraft | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { busy, run } = useAction();

  useEffect(() => {
    let isCurrent = true;
    getShipmentDraft(order.id)
      .then((loaded) => isCurrent && setDraft(loaded))
      .catch((error: Error) => isCurrent && setLoadError(error.message));
    return () => {
      isCurrent = false;
    };
  }, [order.id]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    const isSent = await run("confirm", () => confirmOrder(order.id, { ...draft.address, ...draft.parcel }), (saved) => {
      onSaved(saved);
      return `${order.id} is in Shiprocket. Choose its courier there.`;
    });
    if (isSent) onClose();
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Confirm {order.id}</DialogTitle>
          <DialogDescription>
            {summarizeItems(order)} · {formatRupees(order.total)}. Confirming sends the order to Shiprocket. No courier is booked and nothing is charged until you do that there.
          </DialogDescription>
        </DialogHeader>

        {loadError && <p role="alert" className="text-sm text-rose-500">{loadError}</p>}
        {!draft && !loadError && <p className="py-8 text-center text-sm text-muted-foreground">Reading the address…</p>}

        {draft && (
          <form onSubmit={handleSubmit} className="space-y-5">
            {draft.missing.length > 0 && (
              <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-foreground">
                The saved address is incomplete. Please fill in: {draft.missing.join(", ")}.
              </p>
            )}
            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-3 text-sm font-medium">Deliver to</legend>
              {ADDRESS_FIELDS.map(({ key, label, wide, pattern, hint }) => (
                <label key={key} className={`text-xs text-muted-foreground ${wide ? "sm:col-span-2" : ""}`}>
                  {label}
                  <input
                    required
                    pattern={pattern}
                    title={hint}
                    value={draft.address[key]}
                    onChange={(event) => setDraft({ ...draft, address: { ...draft.address, [key]: event.target.value } })}
                    className={INPUT_CLASS}
                  />
                </label>
              ))}
            </fieldset>
            <fieldset className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <legend className="mb-3 text-sm font-medium">Packed parcel</legend>
              {PARCEL_FIELDS.map(({ key, label }) => (
                <label key={key} className="text-xs text-muted-foreground">
                  {label}
                  <input
                    required
                    type="number"
                    min={0.01}
                    step="any"
                    value={draft.parcel[key] || ""}
                    onChange={(event) => setDraft({ ...draft, parcel: { ...draft.parcel, [key]: Number(event.target.value) } })}
                    className={INPUT_CLASS}
                  />
                </label>
              ))}
            </fieldset>
            <p className="text-sm text-foreground">
              {draft.cashOnDelivery ? `The courier collects ${formatRupees(order.total)} in cash.` : "Already paid, so the courier collects nothing."}
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <ActionButton onClick={onClose} variant="ghost">Not now</ActionButton>
              <ActionButton type="submit" variant="accent" isBusy={busy === "confirm"}>Confirm and send to Shiprocket</ActionButton>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
