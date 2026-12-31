import { createFileRoute } from "@tanstack/react-router";
import { EmailLink, LegalPage, LegalSection, PageLink, POLICY_DATE } from "@/components/shop/LegalPage";

export const Route = createFileRoute("/_shop/terms")({
  head: () => ({
    meta: [{ title: "Terms of service — ReeVibes" }, { name: "description", content: "The terms that apply when you use reevibes.com or place an order." }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage title="Terms of service" intro="These terms apply when you use the ReeVibes website or app, or place an order. By doing so, you agree to them." dateLine={POLICY_DATE}>
      <LegalSection title="Your account">
        <ul>
          <li>You can browse without an account. You need one to place an order.</li>
          <li>Give accurate details and keep your password private. Tell us if you think someone else has used your account.</li>
          <li>If you are under 18, order with the help of a parent or guardian.</li>
          <li>We may suspend an account used for fraud, abuse or false returns.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Products and prices">
        <ul>
          <li>Prices are in Indian rupees (₹) and include applicable taxes. Shipping is free.</li>
          <li>We try to show colours and sizes accurately, but screens and brands differ. Check the size details before you order.</li>
          <li>Stock is limited. Adding a piece to your bag does not reserve it.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Orders and payment">
        <ul>
          <li>You can pay online through Razorpay (UPI, cards and netbanking) or from your ReeVibes wallet, in one way for each order. Some pieces can also be paid for in cash on delivery. Checkout shows it when it is offered.</li>
          <li>Razorpay handles your card and bank details. We never see or store them.</li>
          <li>We may cancel an order if a piece is sold out, a price was clearly wrong or we suspect fraud. You get a full refund if we do.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Coupons and wallet">
        <ul>
          <li>Each coupon shows its own conditions, such as an end date or a minimum order.</li>
          <li>Cashback is added to your wallet after the order is delivered.</li>
          <li>Wallet money can be spent only at ReeVibes.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Delivery, cancellations and returns">
        <p>Our <PageLink to="/shipping">shipping</PageLink> and <PageLink to="/returns">returns and refunds</PageLink> pages are part of these terms.</p>
      </LegalSection>
      <LegalSection title="Reviews">
        <p>Write honest reviews about pieces you have bought. We may show your review with your name on the site, and may hide reviews that are abusive, misleading or unrelated.</p>
      </LegalSection>
      <LegalSection title="Our content">
        <p>The ReeVibes name, logo, text and design belong to us. Brand names and photos belong to their owners. Please do not copy them for business use without permission.</p>
      </LegalSection>
      <LegalSection title="Responsibility">
        <p>We work to keep the site correct and available, but cannot promise it will never have errors or interruptions. Nothing in these terms takes away the rights you have under consumer law.</p>
      </LegalSection>
      <LegalSection title="Law and changes">
        <p>The laws of India apply to these terms. We may update them, and the date at the top shows the latest version. The version in force when you order applies to that order.</p>
        <p>Questions? Email <EmailLink />.</p>
      </LegalSection>
    </LegalPage>
  );
}
