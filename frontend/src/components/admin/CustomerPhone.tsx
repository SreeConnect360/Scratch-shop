import { getContactPhone } from "@/lib/phone";

type Props = {
  phone?: string | null;
  addresses?: readonly unknown[] | null;
};

/** The customer's phone number, saying so when it comes from a saved address rather than their profile. */
export function CustomerPhone({ phone, addresses }: Props) {
  const contact = getContactPhone(phone, addresses);
  if (!contact.phone) return <span className="text-[11px] text-muted-foreground">No phone</span>;
  return (
    <span className="text-[11px] text-muted-foreground tabular-nums">
      {contact.phone}
      {contact.isFromAddress && " (from address)"}
    </span>
  );
}
