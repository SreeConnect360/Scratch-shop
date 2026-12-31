import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:reevibes_native/app/app.dart';
import 'package:reevibes_native/core/storage/local_store.dart';

import 'support/fake_shop.dart';

const List<String> _pages = [
  '/', '/?tab=shop', '/?tab=bag', '/?tab=account', '/browse?gender=Women', '/search', '/collections', '/product/p1', '/product/not-there', '/wishlist', '/orders', //
  '/orders/RV-1', '/orders/RV-1/invoice', '/orders/unknown', '/my-returns', '/coupons', '/addresses', '/profile', '/notifications', '/login', '/register', '/forgot-password', '/about', '/contact', //
  '/privacy', '/terms', '/shipping', '/returns', '/no-such-page',
];

FakeShop _busyShop() => FakeShop()
  ..account = {
    ...FakeShop().account,
    'cart': [lineRow(1, qty: 2), lineRow(2, size: 'L'), {...lineRow(3), 'sizeBreakdown': {'S': 1, 'M': 2}, 'selectedSize': 'Multi-Size (S: 1, M: 2)', 'qty': 3}],
    'wishlist': ['p1', 'p2', 'p3', 'p4'],
    'notifications': [{'id': 'n1', 'title': 'Order on its way', 'body': 'The courier has your parcel.', 'createdAt': DateTime.now().millisecondsSinceEpoch}],
  }
  ..orders = [
    {
      'id': 'RV-1', 'status': 'Delivered', 'itemsJson': [lineRow(1, qty: 2), lineRow(2)], 'total': 2700, 'placedAt': '2026-12-20T08:00:00Z', 'deliveredAt': DateTime.now().subtract(const Duration(days: 1)).toIso8601String(), //
      'courierPartner': 'A courier with a long company name', 'trackingNumber': '123456789012', 'razorpayAmountPaid': 2200, 'walletAmountUsed': 500, 'paymentMethod': 'Razorpay and wallet', //
      'deliverTo': {'name': 'Anna Rao', 'street': '12 Lake Road', 'city': 'Pune', 'state': 'Maharashtra', 'pincode': '411001', 'phone': '9876543210'}, //
      'events': [for (var index = 0; index < 6; index++) {'title': 'Arrived at a sorting centre', 'at': '2026-12-2${index}T08:00:00Z', 'place': 'Pune'}],
    },
    {'id': 'RV-2', 'status': 'Shipped', 'itemsJson': [lineRow(3)], 'total': 1000, 'placedAt': '2026-12-26T08:00:00Z', 'expectedDate': '2027-01-04'},
  ]
  ..purchases = [{'orderId': 'RV-1', 'productId': 'p1', 'name': 'A linen shirt', 'image': ''}]
  ..returns = [{'id': 'R1', 'orderId': 'RV-1', 'productId': 'p2', 'productName': 'A linen shirt with a rather long name', 'status': 'Pickup Scheduled', 'reason': "It doesn't fit", 'qty': 1, 'requestedAt': '2026-12-27T08:00:00Z'}];

Future<void> _show(WidgetTester tester, TestPhone phone, String page, Size size, {double text = 1}) async {
  tester.view
    ..physicalSize = size
    ..devicePixelRatio = 1;
  tester.platformDispatcher.textScaleFactorTestValue = text;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  await tester.pumpWidget(ProviderScope(overrides: phone.overrides, child: ShopApp(start: page, hasSplash: false)));
  for (var round = 0; round < 8; round++) {
    await tester.pump(const Duration(milliseconds: 250));
  }
}

Future<void> _close(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox());
  await tester.pump(const Duration(seconds: 3));
}

void main() {
  for (final (name, size, text) in const [('a small phone with large text', Size(320, 600), 1.35), ('an ordinary phone', Size(390, 844), 1.0), ('a tablet', Size(1000, 700), 1.0)]) {
    for (final page in _pages) {
      testWidgets('$page fits on $name, signed in', (tester) async {
        await _show(tester, TestPhone(shop: _busyShop(), session: anna), page, size, text: text);
        expect(tester.takeException(), isNull);
        await _close(tester);
      });
    }
  }

  for (final page in _pages) {
    testWidgets('$page opens for a guest in the dark theme', (tester) async {
      await _show(tester, TestPhone(store: LocalStore.inMemory({'theme': 'dark'})), page, const Size(360, 740));
      expect(tester.takeException(), isNull);
      await _close(tester);
    });

    testWidgets('$page opens the first time without internet', (tester) async {
      await _show(tester, TestPhone(shop: FakeShop()..isOffline = true), page, const Size(360, 740));
      expect(tester.takeException(), isNull);
      await _close(tester);
    });
  }

  testWidgets('the first start without internet says so and offers another try', (tester) async {
    final phone = TestPhone(shop: FakeShop()..isOffline = true);
    await _show(tester, phone, '/', const Size(390, 844));
    expect(find.text('Oops! No connection'), findsOneWidget);
    phone.shop.isOffline = false;
    await tester.tap(find.text('Try again'));
    for (var round = 0; round < 8; round++) {
      await tester.pump(const Duration(milliseconds: 250));
    }
    expect(find.text('Oops! No connection'), findsNothing);
    await _close(tester);
  });

  testWidgets('the last seen shop opens without internet', (tester) async {
    final store = LocalStore.inMemory({'products': FakeShop().products});
    await _show(tester, TestPhone(shop: FakeShop()..isOffline = true, store: store), '/?tab=shop', const Size(390, 844));
    expect(find.text('8 pieces'), findsOneWidget);
    expect(find.text('Oops! No connection'), findsNothing);
    await _close(tester);
  });

  testWidgets('Wi-Fi without internet is noticed, and the shop comes back by itself', (tester) async {
    final phone = TestPhone();
    await _show(tester, phone, '/?tab=shop', const Size(390, 844));
    expect(find.textContaining('Oops! No internet'), findsNothing);
    phone.shop.isOffline = true;
    await tester.pump(const Duration(minutes: 3));
    await tester.pump(const Duration(seconds: 1));
    expect(find.textContaining('Oops! No internet'), findsOneWidget);
    expect(find.text('8 pieces'), findsOneWidget);
    phone.shop.isOffline = false;
    await tester.pump(const Duration(seconds: 20));
    await tester.pump(const Duration(seconds: 1));
    expect(find.textContaining('Oops! No internet'), findsNothing);
    await _close(tester);
  });
}
