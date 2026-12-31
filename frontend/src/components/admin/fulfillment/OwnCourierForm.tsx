import { useState } from "react";
import { COURIERS, getTrackingPage, OTHER_COURIER } from "@/lib/couriers";
import { shipWithCourier, type AdminOrder, type SavedRecord } from "@/lib/fulfillment";
import { AdminField, FIELD_CLASS } from "../AdminField";
import { ActionButton, useAction } from "./shared";

interface OwnCourierFormProps {
  order: AdminOrder;
  onSaved: (saved: SavedRecord) => void;
  onClose: () => void;
}

/** For parcels handed to Delhivery, Xpressbees or anyone else without Shiprocket. */
export function OwnCourierForm({ order, onSaved, onClose }: OwnCourierFormProps) {
  const known = order.ownCourier ? order.courierPartner ?? "" : COURIERS[0].name;
  const isListed = COURIERS.some(({ name }) => name === known);
  const [choice, setChoice] = useState(isListed ? known : OTHER_COURIER);
  const [otherName, setOtherName] = useState(isListed ? "" : known);
  const [number, setNumber] = useState(order.ownCourier ? order.trackingNumber ?? "" : "");
  /** Null while the link follows the courier and the number. */
  const [typedLink, setTypedLink] = useState<string | null>(order.ownCourier ? order.trackingUrl ?? "" : null);
  const { busy, run } = useAction();

  const courier = choice === OTHER_COURIER ? otherName.trim() : choice;
  const link = typedLink ?? getTrackingPage(choice, number);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const isSent = await run("courier", () => shipWithCourier(order.id, { courier, trackingNumber: number.trim(), trackingUrl: link.trim() }), (saved) => {
      onSaved(saved);
      return order.ownCourier ? "Tracking details saved." : `${order.id} is marked as shipped. The customer has the tracking number.`;
    });
    if (isSent) onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField label="Courier">
          <select value={choice} onChange={(event) => { setChoice(event.target.value); setTypedLink(null); }} className={FIELD_CLASS}>
            {COURIERS.map(({ name }) => <option key={name}>{name}</option>)}
            <option>{OTHER_COURIER}</option>
          </select>
        </AdminField>
        {choice === OTHER_COURIER && (
          <AdminField label="Name of the courier"><input required maxLength={60} value={otherName} onChange={(event) => setOtherName(event.target.value)} className={FIELD_CLASS} /></AdminField>
        )}
        <AdminField label="Tracking number (AWB)">
          <input required pattern="[A-Za-z0-9\/_\-]{3,60}" title="Letters and numbers, as printed on the label" value={number} onChange={(event) => setNumber(event.target.value)} className={`${FIELD_CLASS} font-mono`} />
        </AdminField>
      </div>
      <AdminField label="Tracking link" hint="Customers open it to follow the parcel on the courier's own page. Change it if the courier gave you another one, or leave it empty.">
        <input type="url" pattern="https://.+" placeholder="https://" value={link} onChange={(event) => setTypedLink(event.target.value)} className={FIELD_CLASS} />
      </AdminField>
      <div className="flex flex-wrap justify-end gap-3">
        <ActionButton onClick={onClose} variant="ghost">Not now</ActionButton>
        <ActionButton type="submit" variant="accent" isBusy={busy === "courier"}>{order.ownCourier ? "Save tracking" : "Mark as shipped"}</ActionButton>
      </div>
    </form>
  );
}
