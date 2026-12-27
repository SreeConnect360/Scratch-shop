import { useState } from "react";
import { toast } from "sonner";
import { Edit2, MapPin, Plus, Trash2 } from "@/components/icons";
import { usePortal, type PortalUser } from "@/lib/portal-state";
import { addressLines, readAddress, writeAddress, type AddressDraft } from "@/lib/saved-address";
import { cn } from "@/lib/utils";
import { AddressDialog } from "./AddressDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { CARD, PRIMARY, SECONDARY } from "./styles";

const NEW = -1;

export function AddressesSection({ user }: { user: PortalUser }) {
  const { state, addAddress, updateAddress, removeAddress, setMajorAddress } = usePortal();
  const [editing, setEditing] = useState<number | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const saved = state.addresses[user.id] ?? [];
  const owner = { name: `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim(), phone: user.phone ?? "" };
  const main = saved.includes(state.majorAddresses[user.id]) ? state.majorAddresses[user.id] : saved[0];

  const save = (draft: AddressDraft) => {
    if (editing === NEW) addAddress(user.id, writeAddress(draft));
    else if (editing !== null) updateAddress(user.id, editing, writeAddress(draft));
    setEditing(null);
    toast.success("Address saved.");
  };

  return (
    <>
      <button type="button" onClick={() => setEditing(NEW)} className={PRIMARY}><Plus className="h-4 w-4" /> Add an address</button>
      {saved.length === 0 ? (
        <p className={cn(CARD, "p-6 text-base text-foreground")}>You have no saved addresses. Add one to check out faster.</p>
      ) : (
        <ul className="motion-stagger grid gap-4 sm:grid-cols-2">
          {saved.map((entry, index) => {
            const address = readAddress(entry, owner);
            const isMain = entry === main;
            return (
              <li key={index} className={cn(CARD, "flex flex-col gap-4 p-5", isMain && "border-accent")}>
                <address className="flex-1 text-sm not-italic leading-relaxed text-muted-foreground">
                  {isMain && <span className="mb-2 flex items-center gap-2 text-[13px] font-bold text-accent"><MapPin className="h-4 w-4" /> We deliver here first</span>}
                  <span className="block font-semibold text-foreground">{address.name}</span>
                  {addressLines(address).map((line) => <span key={line} className="block">{line}</span>)}
                  {address.phone && <span className="mt-1 block">{address.phone}</span>}
                </address>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setEditing(index)} className={cn(SECONDARY, "px-4")}><Edit2 className="h-4 w-4" /> Edit</button>
                  {!isMain && <button type="button" onClick={() => setMajorAddress(user.id, entry)} className={cn(SECONDARY, "px-4")}>Deliver here first</button>}
                  <button type="button" aria-label={`Remove the address of ${address.name}`} onClick={() => setRemoving(index)} className={cn(SECONDARY, "w-11 px-0 hover:border-rose-500 hover:text-rose-500")}><Trash2 className="h-4 w-4" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing !== null && (
        <AddressDialog title={editing === NEW ? "New address" : "Edit address"} start={readAddress(editing === NEW ? null : saved[editing], owner)} onSave={save} onClose={() => setEditing(null)} />
      )}
      {removing !== null && (
        <ConfirmDialog title="Remove this address?" text="Orders you already placed are not changed." confirm="Remove address" onConfirm={() => { removeAddress(user.id, removing); setRemoving(null); }} onClose={() => setRemoving(null)} />
      )}
    </>
  );
}
