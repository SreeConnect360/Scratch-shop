import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, LegalSection, OrdersLink, PageLink } from "@/components/shop/LegalPage";

export const Route = createFileRoute("/_shop/about")({
  head: () => ({
    meta: [{ title: "About us — ReeVibes" }, { name: "description", content: "ReeVibes is an online store for everyday fashion for women and men, delivered across India." }],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <LegalPage title="About ReeVibes" intro="ReeVibes is an online fashion store for women and men. We bring shirts, T-shirts, jeans, trousers and dresses together in one place, and deliver them across India.">
      <LegalSection title="How we choose">
        <p>We add pieces one by one and group them into collections that work together. Every product page lists the brand, the sizes we have and how many are left, so you know what you are getting before you order.</p>
      </LegalSection>
      <LegalSection title="How we work">
        <ul>
          <li>Shipping is free on every order.</li>
          <li>You pay online through Razorpay or from your ReeVibes wallet. Some pieces can also be paid for on delivery.</li>
          <li>You can follow each order from <OrdersLink />.</li>
          <li>If something is not right, you have 7 days after delivery to <PageLink to="/returns">return it</PageLink>.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Start here">
        <p>
          Look through the <PageLink to="/categories" search={{ tag: "New" }}>new arrivals</PageLink>, see <PageLink to="/categories" search={{ view: "collections" }}>all collections</PageLink>, or <PageLink to="/contact">write to us</PageLink> with a question.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
