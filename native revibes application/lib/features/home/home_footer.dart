import 'package:flutter/material.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../core/services/phone.dart';
import '../../core/utils/json.dart';
import '../../data/models/store_contact.dart';
import '../../shared/widgets/messages.dart';

const List<({String label, String page})> shopPages = [
  (label: 'New arrivals', page: '/browse?tag=New'),
  (label: 'Trending', page: '/browse?tag=Trending'),
  (label: 'Women', page: '/browse?gender=Women'),
  (label: 'Men', page: '/browse?gender=Men'),
  (label: 'Collections', page: '/collections'),
];
const List<({String label, String page})> helpPages = [
  (label: 'About us', page: '/about'),
  (label: 'Contact', page: '/contact'),
  (label: 'Shipping', page: '/shipping'),
  (label: 'Returns', page: '/returns'),
  (label: 'Privacy', page: '/privacy'),
  (label: 'Terms', page: '/terms'),
];

/// Opens the phone or email app, or says that there is none.
Future<void> contact(BuildContext context, String address) async {
  if (!await openOutside(address)) showMessage(null, 'No app on this phone opens this.', isProblem: true);
}

/// Links and contact details at the end of the homepage, as set in the admin.
class HomeFooter extends StatelessWidget {
  const HomeFooter(this.details, this.contactDetails, {super.key});

  final Json details;
  final StoreContact contactDetails;

  @override
  Widget build(BuildContext context) {
    final muted = context.texts.bodySmall;
    final rights = Text('© ${DateTime.now().year} ReeVibes. All rights reserved.', textAlign: TextAlign.center, style: muted?.copyWith(fontSize: 11));
    if (details['enabled'] == false) return Padding(padding: const EdgeInsets.all(24), child: rights);
    final StoreContact(:phone, :email, :address) = contactDetails;
    return Container(
      color: context.brand.surface,
      padding: const EdgeInsets.fromLTRB(pageMargin, 28, pageMargin, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Image.asset('assets/images/logo.webp', height: 38, semanticLabel: 'ReeVibes'),
          const SizedBox(height: 10),
          Text(Read.text(details['aboutText'], 'Fashion for women and men, chosen piece by piece.'), style: muted),
          const SizedBox(height: 18),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [const Expanded(child: _Links('Shop', shopPages)), const Expanded(child: _Links('Help', helpPages))],
          ),
          if (phone.isNotEmpty || email.isNotEmpty || address.isNotEmpty) ...[
            const SizedBox(height: 14),
            Text('CONTACT US', style: context.texts.labelMedium?.copyWith(letterSpacing: 1)),
            if (phone.isNotEmpty) _Contact('Phone: $phone', contactDetails.phoneLink),
            if (email.isNotEmpty) _Contact('Email: $email', 'mailto:$email'),
            if (address.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(address, style: muted)),
          ],
          const Padding(padding: EdgeInsets.symmetric(vertical: 16), child: Divider()),
          Center(child: rights),
        ],
      ),
    );
  }
}

class _Links extends StatelessWidget {
  const _Links(this.title, this.links);

  final String title;
  final List<({String label, String page})> links;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title.toUpperCase(), style: context.texts.labelMedium?.copyWith(letterSpacing: 1)),
          const SizedBox(height: 4),
          for (final (:label, :page) in links)
            InkWell(
              onTap: () => context.openPage(page),
              child: Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(label, style: context.texts.bodySmall?.copyWith(fontWeight: FontWeight.w600))),
            ),
        ],
      );
}

class _Contact extends StatelessWidget {
  const _Contact(this.text, this.address);

  final String text;
  final String address;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: () => contact(context, address),
        child: Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(text, style: context.texts.bodySmall)),
      );
}
