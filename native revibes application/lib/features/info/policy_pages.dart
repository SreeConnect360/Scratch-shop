import 'package:flutter/material.dart';

import 'legal_page.dart';

/// The names are also the addresses of these pages.
enum Policy { privacy, terms, shipping, returns }

const String _date = 'Last updated: 31 December 2026';

/// The same words as on the website. Change both together, and the date with them.
class PolicyPage extends StatelessWidget {
  const PolicyPage(this.policy, {super.key});

  final Policy policy;

  @override
  Widget build(BuildContext context) => switch (policy) {
        Policy.privacy => const LegalPage(
            title: 'Privacy policy',
            intro: 'This page explains what we collect when you use ReeVibes, why we need it, who helps us process it and what you can ask us to do.',
            date: _date,
            sections: _privacy,
          ),
        Policy.terms => const LegalPage(
            title: 'Terms of service',
            intro: 'These terms apply when you use the ReeVibes website or app, or place an order. By doing so, you agree to them.',
            date: _date,
            sections: _terms,
          ),
        Policy.shipping => const LegalPage(
            title: 'Shipping',
            intro: 'Shipping is free on every order. We deliver within India with courier partners.',
            date: _date,
            sections: _shipping,
          ),
        Policy.returns => const LegalPage(
            title: 'Returns and refunds',
            intro: 'You can return a piece within 7 days of delivery if it is unworn and its tags are still on.',
            date: _date,
            sections: _returns,
          ),
      };
}

const List<TextSection> _privacy = [
  TextSection('What we collect', '''
- **Account details:** your name, email, phone number and delivery addresses, and your date of birth and gender if you add them.
- **Google sign-in:** if you choose it, your name, email address and profile picture from Google.
- **Shopping activity:** your orders, returns, wallet, coupons, bag, wishlist and reviews.
- **Payments:** the amount, status and payment ID. Razorpay collects your card, UPI or bank details, and we do not receive them.
- **Photos:** the pictures you add to a review or a return request. Photos in a review are shown to other shoppers.
- **Location:** only when you tap “Use my location”, to fill in your city, state and pincode. We do not store the location itself.
- **Notifications:** if you allow them, an address for your browser or phone so that messages can reach it. It is deleted when you sign out.'''),
  TextSection('How we use it', '''
- to take payment, deliver your orders and handle returns and refunds
- to sign you in and keep your account safe, including emailed codes
- to send emails about your account and orders
- to answer you when you write to us
- to see which products are popular and prevent fraud
We do not sell your personal information.'''),
  TextSection('Google user data', '''
ReeVibes’ use of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.
We use your Google name, email address and profile picture only to create your account and sign you in. We do not use them for advertising, sell them or pass them on for marketing.'''),
  TextSection('Who helps us', '''
These companies process information for us, each only for its own part of the service:
- **Razorpay** takes payments and sends refunds.
- **Our courier partners** receive your name, address and phone number to deliver and collect parcels.
- **Supabase, Render and Netlify** store our data and run the website.
- **Google** provides Google sign-in, sends our emails, delivers notifications to phones and helps the shopping assistant understand what you type.
- **BigDataCloud** turns your location into a city and pincode when you tap “Use my location”.
We also share information when the law requires it.'''),
  TextSection('Storage in your browser and in our app', '''
We keep your sign-in, bag, theme choice and recently viewed products in your browser or in our app so the shop works between visits. We do not use advertising cookies. Clearing your browser data removes them and signs you out.'''),
  TextSection('How long we keep it', '''
We keep account details while your account is open. We keep order and payment records for as long as tax and accounting rules require, even after an account is closed.'''),
  TextSection('Your choices', '''
- See or correct your details in [your account](/profile).
- Ask for a copy of your information by emailing {email} from your account’s email address.
- Turn notifications and location off at any time in your browser or phone settings.
- Remove ReeVibes from your Google account at any time in your Google settings.'''),
  TextSection('Delete your ReeVibes account', '''
You can delete your account from the website or the ReeVibes app:
1. Sign in and open [your profile](/profile).
2. Choose to delete your account and type DELETE to confirm.
If you cannot sign in, email {email} from your account’s email address with the subject “Delete my account”. You do not need the app for this.
Your profile, addresses, wishlist, bag and wallet balance are deleted at once and cannot be restored. Reviews you wrote stay on the site unless you ask us to remove them. We keep records of past orders and payments for as long as tax and accounting rules require.'''),
  TextSection('Changes and questions', '''
We will update this page when something changes, and the date at the top shows the latest version. For privacy questions or complaints, email {email}.'''),
];

const List<TextSection> _terms = [
  TextSection('Your account', '''
- You can browse without an account. You need one to place an order.
- Give accurate details and keep your password private. Tell us if you think someone else has used your account.
- If you are under 18, order with the help of a parent or guardian.
- We may suspend an account used for fraud, abuse or false returns.'''),
  TextSection('Products and prices', '''
- Prices are in Indian rupees (₹) and include applicable taxes. Shipping is free.
- We try to show colours and sizes accurately, but screens and brands differ. Check the size details before you order.
- Stock is limited. Adding a piece to your bag does not reserve it.'''),
  TextSection('Orders and payment', '''
- You can pay online through Razorpay (UPI, cards and netbanking) or from your ReeVibes wallet, in one way for each order. Some pieces can also be paid for in cash on delivery. Checkout shows it when it is offered.
- Razorpay handles your card and bank details. We never see or store them.
- We may cancel an order if a piece is sold out, a price was clearly wrong or we suspect fraud. You get a full refund if we do.'''),
  TextSection('Coupons and wallet', '''
- Each coupon shows its own conditions, such as an end date or a minimum order.
- Cashback is added to your wallet after the order is delivered.
- Wallet money can be spent only at ReeVibes.'''),
  TextSection('Delivery, cancellations and returns', '''
Our [shipping](/shipping) and [returns and refunds](/returns) pages are part of these terms.'''),
  TextSection('Reviews', '''
Write honest reviews about pieces you have bought. We may show your review with your name on the site, and may hide reviews that are abusive, misleading or unrelated.'''),
  TextSection('Our content', '''
The ReeVibes name, logo, text and design belong to us. Brand names and photos belong to their owners. Please do not copy them for business use without permission.'''),
  TextSection('Responsibility', '''
We work to keep the site correct and available, but cannot promise it will never have errors or interruptions. Nothing in these terms takes away the rights you have under consumer law.'''),
  TextSection('Law and changes', '''
The laws of India apply to these terms. We may update them, and the date at the top shows the latest version. The version in force when you order applies to that order.
Questions? Email {email}.'''),
];

const List<TextSection> _shipping = [
  TextSection('Cost', '''
There is no shipping charge and no minimum order. The total at checkout is what you pay.'''),
  TextSection('After you order', '''
1. We confirm your order and pack it.
2. A courier collects the parcel. Its tracking number then appears in [My orders](/orders).
3. The courier delivers to the address you gave at checkout.'''),
  TextSection('Delivery time', '''
Delivery time depends on your PIN code and the courier. When the courier gives an estimated date, you will see it with your order. Holidays, bad weather and remote addresses can add time.'''),
  TextSection('Address and delivery attempts', '''
Check your address, PIN code and phone number before you pay, because the courier uses them to reach you. If you spot a mistake, email {email} at once. We can only change an address before the parcel leaves.
If a parcel comes back to us because nobody could receive it, email us and we will agree on what to do next.'''),
  TextSection('Late, lost or damaged parcels', '''
If tracking has not moved for several days, or a parcel arrives damaged, email {email} with your order number and photos of the damage. You can also [request a return](/returns) within 7 days of delivery.'''),
];

const List<TextSection> _returns = [
  TextSection('What can be returned', '''
- The request is made within 7 days of delivery.
- The piece is unworn, unwashed and undamaged, with its original tags.
- Damaged, faulty or wrong pieces can be returned too. Add photos so we can see the problem.'''),
  TextSection('How to return', '''
1. Open [My orders](/orders), choose the delivered order and select the return option.
2. Pick the piece, tell us the reason and add photos.
3. We review the request. Once it is approved, a courier collects the piece from your address.
4. We check the piece when it reaches us, then send your refund.
If a returned piece has been worn, washed or damaged, or its tags are missing, we may refuse the refund and will tell you why.'''),
  TextSection('Refunds', '''
- Money paid online goes back to the card, UPI account or bank you paid with, or to your ReeVibes wallet if you choose it.
- Money paid from your wallet goes back to your wallet.
- After we send a refund, banks usually take 5 to 7 working days to show it. Wallet refunds show as soon as they are made.'''),
  TextSection('Cancelling an order', '''
You can cancel from [My orders](/orders) while the cancel button is shown. After the order is on its way it cannot be cancelled, but you can return it once it arrives.
When an order is cancelled, by you or by us, wallet money returns to your wallet at once. Money you paid online goes back to the same UPI ID, card or bank account, usually within 3 days. The order shows how far the refund is.
If we have to cancel, for example because a piece turned out to be sold out, you get a full refund.'''),
  TextSection('Exchanges', '''
We do not swap pieces directly. To get another size or colour, return the first one and place a new order.'''),
  TextSection('Paid, but no order?', '''
Do not pay again. Email {email} with the payment ID from your bank or Razorpay message, and we will find the payment and either confirm the order or refund it.'''),
];
