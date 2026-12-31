import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import '../core/services/phone.dart';
import '../data/models/product.dart';
import '../data/rules/web_links.dart';
import '../shared/widgets/messages.dart';

/// Every way to another page of the app, so links, buttons and notifications behave the same.
extension OpenPages on BuildContext {
  /// The tabs replace each other; every other page lies on top, so Back returns here.
  void openPage(String page) => page == '/' || page.startsWith('/?') ? go(page) : push(page);

  void openProduct(Product product, {String from = ''}) => push('/product/${Uri.encodeComponent(product.id)}', extra: from);

  /// An address an admin typed: a page of the shop, or another website.
  Future<void> openLink(String? address) async {
    final page = WebLinks.toAppPage(address);
    if (page != null) return openPage(page);
    if (!await openOutside(address!.trim())) showMessage(mounted ? this : null, 'This link could not be opened.', isProblem: true);
  }

  /// Back to the page that asked for a sign-in, or home when the app was opened here.
  void leavePage() => canPop() ? pop() : go('/');
}
