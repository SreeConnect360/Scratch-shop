import { useState } from "react";
import { setOrderStatus, type AdminOrder, type SavedRecord } from "@/lib/fulfillment";
import { AdminField, FIELD_CLASS } from "../AdminField";
import { ActionButton, useAction } from "./shared";

const STATUSES = ["Ready to Ship", "Shipped", "Out for Delivery", "Delivered", "Returned to Store"] as const;

interface TrackingUpdateFormProps {
  order: AdminOrder;
  onSaved: (saved: SavedRecord) => void;
}

/** What the owner knows about a parcel. The customer gets a message and sees the place in the tracking list. */
export function TrackingUpdateForm({ order, onSaved }: TrackingUpdateFormProps) {
  const [status, setStatus] = useState<string>(STATUSES.find((entry) => entry === order.status) ?? "Shipped");
  const [place, setPlace] = useState("");
  const [note, setNote] = useState("");
  const { busy, run } = useAction();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const isDone = await run("status", () => setOrderStatus(order.id, status, place.trim(), note.trim()), (saved) => {
      onSaved(saved);
      return "Tracking updated. The customer has been told.";
    });
    if (isDone) {
      setPlace("");
      setNote("");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-3">
      <AdminField label="Status">
        <select value={status} onChange={(event) => setStatus(event.target.value)} className={FIELD_CLASS}>
          {STATUSES.map((entry) => <option key={entry}>{entry}</option>)}
        </select>
      </AdminField>
      <AdminField label="Where it is now"><input maxLength={120} placeholder="Vijayawada hub" value={place} onChange={(event) => setPlace(event.target.value)} className={FIELD_CLASS} /></AdminField>
      <AdminField label="What happened"><input maxLength={160} placeholder="Arrived at the hub" value={note} onChange={(event) => setNote(event.target.value)} className={FIELD_CLASS} /></AdminField>
      <div className="sm:col-span-3">
        <ActionButton type="submit" isBusy={busy === "status"}>Update tracking</ActionButton>
      </div>
    </form>
  );
}
