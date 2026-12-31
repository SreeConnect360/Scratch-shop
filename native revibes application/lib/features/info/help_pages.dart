import 'package:flutter/material.dart';

import '../../core/services/phone.dart';
import '../../shared/widgets/messages.dart';

/// About the store and its rules, at the end of the account page.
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
