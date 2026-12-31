import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:reevibes_native/app/app.dart';
import 'package:reevibes_native/core/storage/secure_store.dart';
import 'package:reevibes_native/core/utils/json.dart';
import 'package:reevibes_native/app/theme/app_theme.dart';
import 'package:reevibes_native/features/authentication/auth_frame.dart';
import 'package:reevibes_native/features/home/bottom_bar.dart';
import 'package:reevibes_native/shared/widgets/buttons.dart';
import 'package:reevibes_native/shared/widgets/price_drop.dart';
import 'package:reevibes_native/shared/widgets/product_card.dart';

import 'support/fake_shop.dart';

const Duration _moment = Duration(milliseconds: 250);

Future<void> _settle(WidgetTester tester, [int rounds = 10]) async {
  for (var round = 0; round < rounds; round++) {
    await tester.pump(_moment);
  }
}

Future<void> _open(WidgetTester tester, TestPhone phone, String page) async {
  tester.view
    ..physicalSize = const Size(400, 1600)
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(ProviderScope(overrides: phone.overrides, child: ShopApp(start: page, hasSplash: false)));
  await _settle(tester);
}

Future<void> _tap(WidgetTester tester, String text) async {
  await tester.tap(find.text(text).last);
  await _settle(tester);
}

Future<void> _close(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox());
  await tester.pump(const Duration(seconds: 8));
}

TestPhone _withBag({List<Json>? bag}) {
  final shop = FakeShop();
  shop.account = {...shop.account, 'cart': bag ?? [lineRow(1, qty: 2)]};
  return TestPhone(shop: shop, session: anna);
}

void main() {
  testWidgets('a guest adds a piece, signs in and finds it in the bag', (tester) async {
    final phone = TestPhone();
    await _open(tester, phone, '/product/p1');
    await _tap(tester, 'Add to bag');
    expect(phone.store.read('guest_bag'), hasLength(1));
    await _tap(tester, 'View bag');
    await _tap(tester, 'Check out');
    expect(find.text('Sign in to order'), findsOneWidget);
    await _tap(tester, 'Sign in');
    await tester.enterText(find.byType(TextField).at(0), 'anna@example.com');
    await tester.enterText(find.byType(TextField).at(1), 'wrong-word');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await _settle(tester);
    expect(find.text('Wrong email or password.'), findsOneWidget);
    await tester.enterText(find.byType(TextField).at(1), 'right-word');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await _settle(tester, 14);
    expect(find.text('Deliver to'), findsOneWidget);
    expect(Read.maps(phone.shop.account['cart']).single['productId'], 'p1');
    expect(phone.secure.values[SecureStore.session], isNotNull);
    expect(phone.store.read('guest_bag'), isNull);
    await _close(tester);
  });

  testWidgets('an online order is recorded with its payment and leaves the bag', (tester) async {
    final phone = _withBag();
    await _open(tester, phone, '/?tab=bag');
    await tester.enterText(find.byType(TextField).first, 'save10');
    await _tap(tester, 'Apply');
    expect(find.text('₹1,800'), findsWidgets);
    await _tap(tester, 'Check out');
    await _tap(tester, 'Continue to payment');
    await _tap(tester, 'Pay ₹1,800');
    expect(find.text('Order placed'), findsOneWidget);
    final bars = tester.widget<AnnotatedRegion<SystemUiOverlayStyle>>(find.ancestor(of: find.text('Order placed'), matching: find.byType(AnnotatedRegion<SystemUiOverlayStyle>)).first).value;
    expect(bars.systemNavigationBarColor, Colors.transparent, reason: 'the green reaches the bottom of the phone');
    expect(Read.map(phone.shop.bodiesOf('POST', '/api/create-order').single)['amount'], 180000);
    final sent = Read.map(phone.shop.bodiesOf('POST', '/api/orders').single);
    expect((sent['total'], sent['walletAmountUsed'], sent['razorpayAmountPaid'], sent['razorpayPaymentId'], sent['appliedCoupon']), (1800, 0, 1800, 'pay_77', 'SAVE10'));
    expect(sent['address'], contains('12 Lake Road, Pune'));
    expect(sent['deliverTo'], {'name': 'Anna Rao', 'phone': '9876543210', 'street': '12 Lake Road', 'city': 'Pune', 'district': 'Pune', 'state': 'Maharashtra', 'pincode': '411001'});
    expect(phone.shop.account['cart'], isEmpty);
    await _close(tester);
  });

  testWidgets('the wallet is filled first and then pays the whole order', (tester) async {
    final phone = _withBag();
    await _open(tester, phone, '/?tab=bag');
    await _tap(tester, 'Check out');
    await _tap(tester, 'Continue to payment');
    expect(find.text('Cash on delivery'), findsNothing);
    await _tap(tester, 'ReeVibes wallet');
    expect(find.textContaining('Add ₹1,500 to continue'), findsOneWidget);
    await _tap(tester, 'Pay ₹2,000 from wallet');
    expect(phone.shop.bodiesOf('POST', '/api/orders'), isEmpty);
    await _tap(tester, 'Add money');
    expect(Read.map(phone.shop.bodiesOf('POST', '/api/wallet/topup').single), {'amount': 1500});
    expect(find.textContaining('After this order ₹0 stays'), findsOneWidget);
    await _tap(tester, 'Pay ₹2,000 from wallet');
    final sent = Read.map(phone.shop.bodiesOf('POST', '/api/orders').single);
    expect((sent['walletAmountUsed'], sent['razorpayAmountPaid']), (2000, 0));
    expect(phone.payment.descriptions.single, 'Money for your ReeVibes wallet');
    expect(find.text('Order placed'), findsOneWidget);
    await _close(tester);
  });

  testWidgets('cash on delivery is offered only when every piece allows it', (tester) async {
    final phone = _withBag();
    phone.shop.products = [for (final row in phone.shop.products) {...row, 'cod_enabled': true}];
    await _open(tester, phone, '/?tab=bag');
    await _tap(tester, 'Check out');
    await _tap(tester, 'Continue to payment');
    await _tap(tester, 'Cash on delivery');
    await _tap(tester, 'Place order');
    final sent = Read.map(phone.shop.bodiesOf('POST', '/api/orders').single);
    expect((sent['paymentMethod'], sent['walletAmountUsed'], sent['razorpayAmountPaid'], sent['razorpayPaymentId']), ('Cash on Delivery (COD)', 0, 0, null));
    expect(phone.payment.descriptions, isEmpty);
    await _close(tester);
  });

  testWidgets('a closed payment places no order and keeps the bag', (tester) async {
    final phone = _withBag()..payment.pays = false;
    await _open(tester, phone, '/?tab=bag');
    await _tap(tester, 'Check out');
    await _tap(tester, 'Continue to payment');
    await _tap(tester, 'Pay ₹2,000');
    expect(find.text('The payment was cancelled.'), findsOneWidget);
    expect(phone.shop.bodiesOf('POST', '/api/orders'), isEmpty);
    expect(phone.shop.account['cart'], hasLength(1));
    await _close(tester);
  });

  testWidgets('a piece that sold out meanwhile is not paid for', (tester) async {
    final phone = _withBag();
    await _open(tester, phone, '/?tab=bag');
    await _tap(tester, 'Check out');
    await _tap(tester, 'Continue to payment');
    phone.shop.products = [for (final row in phone.shop.products) row['id'] == 'p1' ? {...row, 'stock_per_size_json': {'M': 1}} : row];
    await _tap(tester, 'Pay ₹2,000');
    expect(find.textContaining('Only 1 of'), findsOneWidget);
    expect(phone.shop.bodiesOf('POST', '/api/create-order'), isEmpty);
    await _close(tester);
  });

  testWidgets('a paid order the server could not record warns against paying again and is kept', (tester) async {
    final phone = _withBag()..shop.refusedOrders = 3;
    await _open(tester, phone, '/?tab=bag');
    await _tap(tester, 'Check out');
    await _tap(tester, 'Continue to payment');
    await _tap(tester, 'Pay ₹2,000');
    await _settle(tester, 30);
    expect(find.text("Please don't pay again"), findsOneWidget);
    expect(find.textContaining('pay_77'), findsOneWidget);
    expect(phone.secure.values[SecureStore.paidOrder], isNotNull);
    await _close(tester);
  });

  testWidgets('wanting more than there is asks before going on', (tester) async {
    final phone = _withBag(bag: [lineRow(1, size: 'S', qty: 9)]);
    await _open(tester, phone, '/?tab=bag');
    await _tap(tester, 'Check out');
    expect(find.text('Some pieces are limited'), findsOneWidget);
    await _tap(tester, 'Order what is available');
    expect(find.text('Deliver to'), findsOneWidget);
    expect(Read.maps(phone.shop.account['cart']).single['qty'], 3);
    await _close(tester);
  });

  testWidgets('holding a card offers its sizes, a tap opens its page', (tester) async {
    final phone = _withBag(bag: const []);
    await _open(tester, phone, '/?tab=shop');
    final card = find.byType(ProductCard).first;
    expect(find.descendant(of: card, matching: find.byIcon(Icons.shopping_bag_outlined)), findsNothing);
    await tester.longPress(card);
    await _settle(tester);
    await _tap(tester, 'Add to bag');
    expect(phone.shop.account['cart'], hasLength(1));
    await tester.longPress(find.byType(ProductCard).first);
    await _settle(tester);
    await _tap(tester, 'See all details');
    expect(find.text('Buy now'), findsOneWidget);
    await _close(tester);
  });

  testWidgets('removing a line asks first and can be undone', (tester) async {
    final phone = _withBag();
    await _open(tester, phone, '/?tab=bag');
    await tester.tap(find.byIcon(Icons.delete_outline_rounded).first);
    await _settle(tester);
    expect(find.text('Remove from your bag?'), findsOneWidget);
    expect(phone.shop.account['cart'], hasLength(1));
    await _tap(tester, 'Remove');
    expect(phone.shop.account['cart'], isEmpty);
    await _tap(tester, 'Undo');
    expect(phone.shop.account['cart'], hasLength(1));
    await _close(tester);
  });

  testWidgets('an order is cancelled with a reason', (tester) async {
    final phone = _withBag();
    phone.shop.orders = [{'id': 'RV-9', 'status': 'Processing', 'itemsJson': [lineRow(1)], 'total': 1000, 'placedAt': '2026-12-28T08:00:00Z', 'razorpayAmountPaid': 1000}];
    await _open(tester, phone, '/orders/RV-9');
    await _tap(tester, 'Cancel order');
    await _tap(tester, 'Choose');
    await _tap(tester, 'I changed my mind');
    await _tap(tester, 'Cancel order');
    expect(find.textContaining('₹1,000 is going back to your UPI (anna@bank)'), findsOneWidget);
    expect(Read.map(phone.shop.bodiesOf('POST', '/cancel').single)['reason'], 'I changed my mind');
    await _close(tester);
  });

  testWidgets('the invoice opens in the app and can be downloaded there', (tester) async {
    final phone = _withBag();
    phone.shop.orders = [{'id': 'RV-9', 'status': 'Processing', 'itemsJson': [lineRow(1)], 'total': 1000, 'placedAt': '2026-12-28T08:00:00Z', 'razorpayAmountPaid': 1000}];
    await _open(tester, phone, '/orders/RV-9');
    expect(find.text('Download'), findsNothing);
    await _tap(tester, 'Invoice');
    expect(find.bySemanticsLabel('Page 1 of the invoice'), findsOneWidget);
    await _tap(tester, 'Download');
    expect(phone.documents.saved, ['ReeVibes-invoice-RV-9.pdf']);
    expect(find.text('The invoice is in your Downloads.'), findsOneWidget);
    await _close(tester);
  });

  testWidgets('phones with navigation keys keep a strip for them, and sheets end above it', (tester) async {
    final phone = _withBag(bag: const []);
    tester.view.viewPadding = const FakeViewPadding(bottom: 48);
    tester.view.padding = const FakeViewPadding(bottom: 48);
    await _open(tester, phone, '/?tab=shop');
    const edge = 1600 - 48;
    expect(tester.getBottomLeft(find.byType(ShopBottomBar)).dy, edge);
    await tester.longPress(find.byType(ProductCard).first);
    await _settle(tester);
    expect(tester.getBottomLeft(find.widgetWithText(GoldButton, 'Add to bag')).dy, lessThan(edge));
    await _close(tester);
  });

  testWidgets('low keys are known as keys because the phone says so', (tester) async {
    final phone = _withBag(bag: const [])..screen.keys = true;
    tester.view.viewPadding = const FakeViewPadding(bottom: 24);
    tester.view.padding = const FakeViewPadding(bottom: 24);
    await _open(tester, phone, '/?tab=shop');
    expect(tester.getBottomLeft(find.byType(ShopBottomBar)).dy, 1600 - 24);
    await _close(tester);
  });

  testWidgets('phones used with gestures keep the button above their line', (tester) async {
    final phone = _withBag(bag: const []);
    tester.view.viewPadding = const FakeViewPadding(bottom: 24);
    tester.view.padding = const FakeViewPadding(bottom: 24);
    await _open(tester, phone, '/?tab=shop');
    await tester.longPress(find.byType(ProductCard).first);
    await _settle(tester);
    expect(tester.getBottomLeft(find.widgetWithText(GoldButton, 'Add to bag')).dy, lessThanOrEqualTo(1600 - 24 - 16));
    await _close(tester);
  });

  testWidgets('the protection ends however the photo is closed', (tester) async {
    final phone = _withBag(bag: const []);
    await _open(tester, phone, '/?tab=shop');
    await _tap(tester, productRow(7)['name'] as String);
    for (final close in [() async => tester.binding.handlePopRoute(), () async => tester.tap(find.bySemanticsLabel('Close photos'))]) {
      phone.screen.calls.clear();
      await tester.tapAt(const Offset(200, 300));
      await _settle(tester);
      expect(phone.screen.calls, [true]);
      await close();
      await _settle(tester);
      expect(phone.screen.calls, [true, false]);
    }
    await _close(tester);
  });

  testWidgets('photos are protected only while they are open full screen', (tester) async {
    final phone = _withBag();
    await _open(tester, phone, '/product/p1');
    expect(phone.screen.calls, isEmpty);
    await tester.tapAt(const Offset(200, 300));
    await _settle(tester);
    expect(phone.screen.calls, [true]);
    await tester.tap(find.bySemanticsLabel('Close photos'));
    await _settle(tester);
    expect(phone.screen.calls, [true, false]);
    await _close(tester);
  });

  testWidgets('clearing notifications and signing out from the menu ask first', (tester) async {
    final phone = _withBag();
    phone.shop.account = {...phone.shop.account, 'notifications': [{'id': 'n1', 'title': 'On its way', 'body': 'Soon.', 'createdAt': DateTime.now().millisecondsSinceEpoch}]};
    await _open(tester, phone, '/notifications');
    await _tap(tester, 'Clear all');
    expect(find.text('Clear all notifications?'), findsOneWidget);
    await _tap(tester, 'Keep them');
    expect(find.text('On its way'), findsOneWidget);
    await _tap(tester, 'Clear all');
    await _tap(tester, 'Clear all');
    expect(find.text('On its way'), findsNothing);
    await _close(tester);
    await _open(tester, phone, '/');
    await tester.tap(find.bySemanticsLabel('Menu'));
    await _settle(tester);
    await _tap(tester, 'Sign out');
    expect(phone.secure.values, contains(SecureStore.account));
    await _tap(tester, 'Sign out');
    expect(phone.secure.values, isNot(contains(SecureStore.account)));
    await _close(tester);
  });

  testWidgets('password hints leave one by one, and the box with the last', (tester) async {
    await tester.pumpWidget(MaterialApp(theme: buildTheme(Brightness.light), home: const Scaffold(body: PasswordChecklist('abc'))));
    expect(find.text('One lowercase letter'), findsNothing);
    expect(find.text('One capital letter'), findsOneWidget);
    await tester.pumpWidget(MaterialApp(theme: buildTheme(Brightness.light), home: const Scaffold(body: PasswordChecklist('Abcdef1@'))));
    await tester.pump(const Duration(seconds: 1));
    expect(find.byType(Icon), findsNothing);
  });

  testWidgets('a card hides the percentage when the owner says so, the page still shows it', (tester) async {
    final phone = _withBag(bag: const []);
    phone.shop.products = [productRow(1, more: {'show_card_discount': false}), productRow(2)];
    await _open(tester, phone, '/?tab=shop');
    expect(find.byType(PriceDrop), findsOneWidget);
    await _tap(tester, productRow(1)['name'] as String);
    expect(find.textContaining('50% off'), findsOneWidget);
    await _close(tester);
  });

  testWidgets('a delivered piece can be returned', (tester) async {
    final phone = _withBag();
    phone.shop.orders = [
      {'id': 'RV-9', 'status': 'Delivered', 'itemsJson': [lineRow(1, qty: 2)], 'total': 1800, 'placedAt': '2026-12-20T08:00:00Z', 'razorpayAmountPaid': 1800, 'deliveredAt': DateTime.now().subtract(const Duration(days: 2)).toIso8601String()},
    ];
    await _open(tester, phone, '/orders/RV-9');
    await _tap(tester, 'Return');
    await _tap(tester, 'Choose');
    await _tap(tester, "It doesn't fit");
    expect(find.textContaining('₹900 goes to the account you paid with'), findsOneWidget);
    await _tap(tester, 'Ask for a return');
    final sent = Read.map(phone.shop.bodiesOf('POST', '/api/returns').single);
    expect((sent['orderId'], sent['productId'], sent['qty'], sent['reason'], sent['refundMethod']), ('RV-9', 'p1', 1, "It doesn't fit", 'Original Payment Method'));
    await _close(tester);
  });

  testWidgets('the arrival day follows the first address until another pincode is chosen', (tester) async {
    final phone = _withBag();
    final first = Read.texts(phone.shop.account['addresses']).single;
    phone.shop.account = {...phone.shop.account, 'addresses': [first, first.replaceAll('411001', '500001').replaceAll('Pune', 'Hyderabad')]};
    await _open(tester, phone, '/product/p1');
    expect(find.text('411001, Pune'), findsOneWidget);
    await _tap(tester, '411001, Pune');
    // The list has whole addresses, the box only the pincode and the town.
    await _tap(tester, '12 Lake Road, Hyderabad, Maharashtra 500001');
    expect(phone.store.read('delivery_pincode'), '500001');
    expect(find.textContaining('12 Lake Road'), findsNothing);
    await _tap(tester, '500001, Hyderabad');
    await _tap(tester, '12 Lake Road, Pune, Maharashtra 411001');
    expect(phone.store.read('delivery_pincode'), '');
    await _close(tester);
  });

  testWidgets('a wished piece leaves the wishlist only after a yes', (tester) async {
    final phone = _withBag();
    phone.shop.account = {...phone.shop.account, 'wishlist': ['p1']};
    await _open(tester, phone, '/wishlist');
    final heart = find.bySemanticsLabel(RegExp('^Remove .* from wishlist'));
    await tester.tap(heart.first);
    await _settle(tester);
    expect(phone.shop.account['wishlist'], ['p1']);
    await _tap(tester, 'Remove');
    expect(phone.shop.account['wishlist'], isEmpty);
    await _close(tester);
  });

  testWidgets('the contact page shows what the store filled in', (tester) async {
    final phone = _withBag();
    await _open(tester, phone, '/contact');
    expect(find.text('Phone'), findsOneWidget);
    expect(find.text('1 Shop Street, Pune'), findsOneWidget);
    await _close(tester);
    phone.shop.contact = {'email': 'help@example.com', 'phone': '', 'address': ''};
    await _open(tester, phone, '/contact');
    expect(find.text('Phone'), findsNothing);
    expect(find.text('Address'), findsNothing);
    await _close(tester);
  });

  testWidgets('a new address needs a pincode and is saved with the account', (tester) async {
    final phone = _withBag();
    await _open(tester, phone, '/addresses');
    await _tap(tester, 'Change');
    await tester.enterText(find.byType(TextField).at(2), '12');
    await _tap(tester, 'Save address');
    expect(find.text('Enter a 6-digit pincode.'), findsOneWidget);
    await tester.enterText(find.byType(TextField).at(2), '411002');
    await _tap(tester, 'Save address');
    expect(Read.texts(phone.shop.account['addresses']).single, contains('411002'));
    await _close(tester);
  });

  testWidgets('details are saved, with the phone number in the format of the website', (tester) async {
    final phone = _withBag();
    await _open(tester, phone, '/profile');
    // Digits do not belong in a name and are left out.
    await tester.enterText(find.byType(TextField).at(0), 'Annika7');
    await tester.enterText(find.byType(TextField).at(2), '98765');
    await _tap(tester, 'Save');
    expect(find.text('Enter all 10 digits of your phone number.'), findsOneWidget);
    await tester.enterText(find.byType(TextField).at(2), '9123456780');
    await _tap(tester, 'Save');
    expect((phone.shop.account['first_name'], phone.shop.account['phone']), ('Annika', '+91 9123456780'));
    await _close(tester);
  });

  testWidgets('Back from a tab leads to the homepage', (tester) async {
    await _open(tester, TestPhone(), '/?tab=account');
    expect(find.text('Your account'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await _settle(tester);
    expect(find.text('Your account'), findsNothing);
    await _close(tester);
  });

  testWidgets('signing out takes everything personal off the phone', (tester) async {
    final phone = _withBag();
    await _open(tester, phone, '/?tab=account');
    await _tap(tester, 'Sign out');
    await _tap(tester, 'Sign out');
    expect(find.text('Your account'), findsOneWidget);
    expect(phone.secure.values.keys, isNot(anyOf(contains(SecureStore.session), contains(SecureStore.account), contains(SecureStore.orders))));
    await _close(tester);
  });
}
