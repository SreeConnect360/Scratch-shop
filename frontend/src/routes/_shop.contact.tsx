import { createFileRoute } from "@tanstack/react-router";
import { EmailLink, LegalPage, LegalSection, OrdersLink, PageLink } from "@/components/shop/LegalPage";
import { phoneLink } from "@/lib/contact";
import { usePortal } from "@/lib/portal-state";

export const Route = createFileRoute("/_shop/contact")({
  head: () => ({
    meta: [{ title: "Contact us — ReeVibes" }, { name: "description", content: "Email ReeVibes for help with an order, a return, a payment or your account." }],
  }),
  component: ContactPage,
});

function ContactPage() {
  const { phone, address } = usePortal().state.contact;
  return (
    <LegalPage title="Contact us" intro="Write to us about an order, a return, a payment or your account. Email is the best way to reach us.">
      <LegalSection title="Email">
        <p className="break-words font-serif text-2xl"><EmailLink /></p>
        <p>Please write from the email address on your ReeVibes account and include:</p>
        <ul>
          <li>your order number, if it is about an order</li>
          <li>photos, if a piece arrived damaged or is not what you ordered</li>
          <li>the payment ID, if money was taken but you see no order</li>
        </ul>
        <p>Never send us your password, card number or a one-time code. We will not ask for them.</p>
      </LegalSection>
      {phone && (
        <LegalSection title="Phone">
          <p className="break-words font-serif text-2xl"><a href={phoneLink(phone)} className="text-foreground underline underline-offset-4 transition-colors hover:text-accent">{phone}</a></p>
        </LegalSection>
      )}
      {address && <LegalSection title="Address"><address className="whitespace-pre-line not-italic">{address}</address></LegalSection>}
      <LegalSection title="Often quicker">
        <ul>
          <li>To track, cancel or return an order, open <OrdersLink />.</li>
          <li>To change your name, phone or address, open <PageLink to="/account" search={{ tab: "profile" }}>your account</PageLink>.</li>
          <li>For delivery questions, read about <PageLink to="/shipping">shipping</PageLink>. For money back, read about <PageLink to="/returns">returns and refunds</PageLink>.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Complaints">
        <p>If we have not solved a problem, email <EmailLink /> with “Complaint” and your order number in the subject, so we can review it again.</p>
      </LegalSection>
    </LegalPage>
  );
}
