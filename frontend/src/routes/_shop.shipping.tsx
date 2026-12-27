import { createFileRoute } from "@tanstack/react-router";
import { EmailLink, LegalPage, LegalSection, OrdersLink, PageLink, POLICY_DATE } from "@/components/shop/LegalPage";

export const Route = createFileRoute("/_shop/shipping")({
  head: () => ({
    meta: [{ title: "Shipping — ReeVibes" }, { name: "description", content: "Shipping is free on every ReeVibes order in India. How dispatch, tracking and delivery work." }],
  }),
  component: ShippingPage,
});

function ShippingPage() {
  return (
    <LegalPage title="Shipping" intro="Shipping is free on every order. We deliver within India with courier partners." dateLine={POLICY_DATE}>
      <LegalSection title="Cost">
        <p>There is no shipping charge and no minimum order. The total at checkout is what you pay.</p>
      </LegalSection>
      <LegalSection title="After you order">
        <ol>
          <li>We confirm your order and pack it.</li>
          <li>A courier collects the parcel. Its tracking number then appears in <OrdersLink />.</li>
          <li>The courier delivers to the address you gave at checkout.</li>
        </ol>
      </LegalSection>
      <LegalSection title="Delivery time">
        <p>Delivery time depends on your PIN code and the courier. When the courier gives an estimated date, you will see it with your order. Holidays, bad weather and remote addresses can add time.</p>
      </LegalSection>
      <LegalSection title="Address and delivery attempts">
        <p>Check your address, PIN code and phone number before you pay, because the courier uses them to reach you. If you spot a mistake, email <EmailLink /> at once. We can only change an address before the parcel leaves.</p>
        <p>If a parcel comes back to us because nobody could receive it, email us and we will agree on what to do next.</p>
      </LegalSection>
      <LegalSection title="Late, lost or damaged parcels">
        <p>If tracking has not moved for several days, or a parcel arrives damaged, email <EmailLink /> with your order number and photos of the damage. You can also <PageLink to="/returns">request a return</PageLink> within 7 days of delivery.</p>
      </LegalSection>
    </LegalPage>
  );
}
