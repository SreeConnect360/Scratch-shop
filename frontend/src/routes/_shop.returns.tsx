import { createFileRoute } from "@tanstack/react-router";
import { EmailLink, LegalPage, LegalSection, OrdersLink, POLICY_DATE } from "@/components/shop/LegalPage";

export const Route = createFileRoute("/_shop/returns")({
  head: () => ({
    meta: [{ title: "Returns, refunds and cancellations — ReeVibes" }, { name: "description", content: "Return unworn pieces within 7 days of delivery. How returns, refunds and cancellations work at ReeVibes." }],
  }),
  component: ReturnsPage,
});

function ReturnsPage() {
  return (
    <LegalPage title="Returns and refunds" intro="You can return a piece within 7 days of delivery if it is unworn and its tags are still on." dateLine={POLICY_DATE}>
      <LegalSection title="What can be returned">
        <ul>
          <li>The request is made within 7 days of delivery.</li>
          <li>The piece is unworn, unwashed and undamaged, with its original tags.</li>
          <li>Damaged, faulty or wrong pieces can be returned too. Add photos so we can see the problem.</li>
        </ul>
      </LegalSection>
      <LegalSection title="How to return">
        <ol>
          <li>Open <OrdersLink />, choose the delivered order and select the return option.</li>
          <li>Pick the piece, tell us the reason and add photos.</li>
          <li>We review the request. Once it is approved, a courier collects the piece from your address.</li>
          <li>We check the piece when it reaches us, then send your refund.</li>
        </ol>
        <p>If a returned piece has been worn, washed or damaged, or its tags are missing, we may refuse the refund and will tell you why.</p>
      </LegalSection>
      <LegalSection title="Refunds">
        <ul>
          <li>Money paid online goes back to the card, UPI account or bank you paid with, or to your ReeVibes wallet if you choose it.</li>
          <li>Money paid from your wallet goes back to your wallet.</li>
          <li>After we send a refund, banks usually take 5 to 7 working days to show it. Wallet refunds show as soon as they are made.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Cancelling an order">
        <p>You can cancel from <OrdersLink /> while the cancel button is shown. After the order is on its way it cannot be cancelled, but you can return it once it arrives.</p>
        <p>When an order is cancelled, by you or by us, wallet money returns to your wallet at once. Money you paid online goes back to the same UPI ID, card or bank account, usually within 3 days. The order shows how far the refund is.</p>
        <p>If we have to cancel, for example because a piece turned out to be sold out, you get a full refund.</p>
      </LegalSection>
      <LegalSection title="Exchanges">
        <p>We do not swap pieces directly. To get another size or colour, return the first one and place a new order.</p>
      </LegalSection>
      <LegalSection title="Paid, but no order?">
        <p>Do not pay again. Email <EmailLink /> with the payment ID from your bank or Razorpay message, and we will find the payment and either confirm the order or refund it.</p>
      </LegalSection>
    </LegalPage>
  );
}
