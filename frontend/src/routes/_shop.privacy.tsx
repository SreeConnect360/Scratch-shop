import { createFileRoute } from "@tanstack/react-router";
import { EmailLink, LegalPage, LegalSection, PageLink, POLICY_DATE } from "@/components/shop/LegalPage";

export const Route = createFileRoute("/_shop/privacy")({
  head: () => ({
    meta: [{ title: "Privacy policy — ReeVibes" }, { name: "description", content: "What information ReeVibes collects, why, who helps us process it and how to have it deleted." }],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" intro="This page explains what we collect when you use ReeVibes, why we need it, who helps us process it and what you can ask us to do." dateLine={POLICY_DATE}>
      <LegalSection title="What we collect">
        <ul>
          <li><strong>Account details:</strong> your name, email, phone number and delivery addresses, and your date of birth and gender if you add them.</li>
          <li><strong>Google sign-in:</strong> if you choose it, your name, email address and profile picture from Google.</li>
          <li><strong>Shopping activity:</strong> your orders, returns, wallet, coupons, bag, wishlist and reviews.</li>
          <li><strong>Payments:</strong> the amount, status and payment ID. Razorpay collects your card, UPI or bank details, and we do not receive them.</li>
          <li><strong>Return photos:</strong> the pictures you add to a return request.</li>
        </ul>
      </LegalSection>
      <LegalSection title="How we use it">
        <ul>
          <li>to take payment, deliver your orders and handle returns and refunds</li>
          <li>to sign you in and keep your account safe, including emailed codes</li>
          <li>to send emails about your account and orders</li>
          <li>to answer you when you write to us</li>
          <li>to see which products are popular and prevent fraud</li>
        </ul>
        <p>We do not sell your personal information.</p>
      </LegalSection>
      <LegalSection title="Google user data">
        <p>ReeVibes’ use of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.</p>
        <p>We use your Google name, email address and profile picture only to create your account and sign you in. We do not use them for advertising, sell them or pass them on for marketing.</p>
      </LegalSection>
      <LegalSection title="Who helps us">
        <p>These companies process information for us, each only for its own part of the service:</p>
        <ul>
          <li><strong>Razorpay</strong> takes payments and sends refunds.</li>
          <li><strong>Shiprocket and its couriers</strong> receive your name, address and phone number to deliver and collect parcels.</li>
          <li><strong>Supabase, Render and Netlify</strong> store our data and run the website.</li>
          <li><strong>Google</strong> provides Google sign-in and sends our emails.</li>
        </ul>
        <p>We also share information when the law requires it.</p>
      </LegalSection>
      <LegalSection title="Storage in your browser">
        <p>We keep your sign-in, bag, theme choice and recently viewed products in your browser so the shop works between visits. We do not use advertising cookies. Clearing your browser data removes them and signs you out.</p>
      </LegalSection>
      <LegalSection title="How long we keep it">
        <p>We keep account details while your account is open. We keep order and payment records for as long as tax and accounting rules require, even after an account is closed.</p>
      </LegalSection>
      <LegalSection title="Your choices">
        <ul>
          <li>See or correct your details in <PageLink to="/account" search={{ tab: "profile" }}>your account</PageLink>.</li>
          <li>Ask for a copy of your information, or ask us to delete your account, by emailing <EmailLink /> from your account’s email address.</li>
          <li>Remove ReeVibes from your Google account at any time in your Google settings.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Changes and questions">
        <p>We will update this page when something changes, and the date at the top shows the latest version. For privacy questions or complaints, email <EmailLink />.</p>
      </LegalSection>
    </LegalPage>
  );
}
