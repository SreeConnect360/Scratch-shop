import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage, LegalSection } from "@/components/shop/LegalPage";

export const Route = createFileRoute("/_shop/privacy")({
  head: () => ({ meta: [{ title: "Privacy Policy — ReeVibes" }] }),
  component: PrivacyPolicyPage,
});

function PrivacyPolicyPage() {
  return (
    <LegalPage
      title="Privacy & Data Policy"
      intro="At Maison ReeVibes, we prioritize your absolute digital privacy and commit to safeguarding your personal information with bank-grade security protocols."
      dateLine="Last Updated: July 24, 2026 | Version 2.4"
    >
      <LegalSection title="1. Information We Collect">
        <p>
          We collect information to provide superior, tailored shopping experiences. This includes:
        </p>
        <ul>
          <li><strong>Account Information:</strong> Your name, email address, contact phone number, and delivery details provided during sign-up or checkout.</li>
          <li><strong>Google OAuth Data:</strong> When utilizing "Continue with Google", we access your basic profile (full name, email address, profile picture URL) strictly to authenticate your account.</li>
          <li><strong>Transactional Records:</strong> Order details, purchase history, and shipping preferences to fulfill your orders.</li>
        </ul>
      </LegalSection>
      <LegalSection title="2. Google OAuth User Data Compliance">
        <p>
          ReeVibes adheres to the Google API Services User Data Policy, including the Limited Use requirements.
        </p>
        <p>
          We use Google OAuth credentials strictly to authenticate your identity. We do not store, sell, or utilize your Google authentication credentials or profile data for third-party marketing, advertisement targeting, or unauthorized profiling.
        </p>
      </LegalSection>
      <LegalSection title="3. How We Use Your Data">
        <p>
          Your personal data is used solely for the following operational purposes:
        </p>
        <ul>
          <li>Processing, fulfilling, and dispatching luxury product orders via logistics partners.</li>
          <li>Sending transactional notifications, tracking updates, and account security OTP codes.</li>
          <li>Customizing your personal fashion feed and curating bespoke recommendations.</li>
          <li>Ensuring platform integrity and preventing fraudulent activity.</li>
        </ul>
      </LegalSection>
      <LegalSection title="4. Cookies & Personalization">
        <p>
          Maison ReeVibes utilizes essential session cookies and persistent state tokens to preserve your active shopping cart, theme preferences, and authentication state. You may clear your browser storage at any time to purge cached credentials.
        </p>
      </LegalSection>
      <LegalSection title="5. Your Data Rights & Contact">
        <p>
          You retain full rights to request access, correction, or deletion of your personal data stored on our servers. For privacy inquiries or data deletion requests, contact our Data Concierge:
        </p>
        <p>
          Data Concierge Officer: <a href="mailto:hello@reevibes.com" className="text-foreground underline underline-offset-4 hover:text-accent">hello@reevibes.com</a>
        </p>
        <p>
          <Link to="/account" search={{ tab: "profile" }} className="text-foreground underline underline-offset-4 hover:text-accent">Manage Profile</Link>
        </p>
      </LegalSection>
    </LegalPage>
  );
}
