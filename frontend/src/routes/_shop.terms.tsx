import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, LegalSection } from "@/components/shop/LegalPage";

export const Route = createFileRoute("/_shop/terms")({
  head: () => ({ meta: [{ title: "Terms of Service — ReeVibes" }] }),
  component: TermsOfServicePage,
});

function TermsOfServicePage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro="Welcome to Maison ReeVibes. By accessing our platform or purchasing curated items, you agree to comply with and be bound by the following conditions."
      dateLine="Effective Date: July 24, 2026 | Version 2.4"
    >
      <LegalSection title="1. Acceptance of Terms">
        <p>
          By accessing, browsing, or placing an order on Maison ReeVibes (including our web platform and mobile services), you acknowledge having read, understood, and agreed to these Terms of Service in full. If you do not agree, please discontinue usage of the platform.
        </p>
      </LegalSection>
      <LegalSection title="2. User Account & Authentication">
        <p>
          When creating an account or authenticating via Google Single Sign-On, you agree to provide accurate and complete credentials. You remain solely responsible for maintaining the confidentiality of your account session.
        </p>
      </LegalSection>
      <LegalSection title="3. Orders, Pricing & Payments">
        <ul>
          <li>All product prices are stated in INR (₹) or local currency equivalents, inclusive of applicable taxes.</li>
          <li>Payments are processed securely via encrypted gateways (Razorpay & verified payment providers).</li>
          <li>Maison ReeVibes reserves the right to cancel or adjust orders in cases of pricing errors or inventory unavailability.</li>
        </ul>
      </LegalSection>
      <LegalSection title="4. Shipping, Returns & Exchanges">
        <p>
          We offer express delivery across covered postal zones. Items in original condition with tags intact can be returned within 7 days of delivery. Request a return from My Orders.
        </p>
      </LegalSection>
      <LegalSection title="5. Intellectual Property & Governing Law">
        <p>
          All branding, typography, photography, design elements, and liquid glass assets are the exclusive intellectual property of Maison ReeVibes. Unauthorized reproduction is strictly prohibited. These terms are governed by the laws of India.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
