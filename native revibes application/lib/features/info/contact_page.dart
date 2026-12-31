import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../data/models/store_contact.dart';
import '../../data/repositories/catalog.dart';
import 'legal_page.dart';

class ContactPage extends ConsumerWidget {
  const ContactPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final StoreContact(:phone, :address, :phoneLink) = ref.watch(catalogProvider.select((catalog) => catalog.contact));
    return LegalPage(
      title: 'Contact us',
      intro: 'Write to us about an order, a return, a payment or your account. Email is the best way to reach us.',
      sections: [
        const TextSection('Email', '''
{email}
Please write from the email address on your ReeVibes account and include:
- your order number, if it is about an order
- photos, if a piece arrived damaged or is not what you ordered
- the payment ID, if money was taken but you see no order
Never send us your password, card number or a one-time code. We will not ask for them.'''),
        if (phone.isNotEmpty) TextSection('Phone', '[$phone]($phoneLink)'),
        if (address.isNotEmpty) TextSection('Address', address),
        const TextSection('Often quicker', '''
- To track, cancel or return an order, open [My orders](/orders).
- To change your name or phone, open [your profile](/profile). Your addresses are under [Addresses](/addresses).
- For delivery questions, read about [shipping](/shipping). For money back, read about [returns and refunds](/returns).'''),
        const TextSection('Complaints', '''
If we have not solved a problem, email {email} with “Complaint” and your order number in the subject, so we can review it again.'''),
      ],
    );
  }
}
