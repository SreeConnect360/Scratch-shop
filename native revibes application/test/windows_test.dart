import 'dart:ui' show DisplayFeature, DisplayFeatureState, DisplayFeatureType;

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:reevibes_native/app/app.dart';
import 'package:reevibes_native/features/categories/filter_sheet.dart';
import 'package:reevibes_native/features/home/bottom_bar.dart';
import 'package:reevibes_native/features/home/side_rail.dart';
import 'package:reevibes_native/features/orders/order_page.dart';
import 'package:reevibes_native/features/products/gallery.dart';
import 'package:reevibes_native/features/products/photo_viewer.dart';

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

/// Foldables, flip phones, tablets and a panel in Android XR, in the units Android measures windows in.
const Size _flip = Size(412, 1006);
const Size _flipCover = Size(360, 399);
const Size _book = Size(851, 883);
const Size _bookOuter = Size(411, 658);
const Size _narrowBook = Size(690, 829);
const Size _smallTablet = Size(600, 960);
const Size _wideBook = Size(933, 700);
const Size _xrPanel = Size(1180, 760);

Future<void> _settle(WidgetTester tester) async {
  for (var round = 0; round < 8; round++) {
    await tester.pump(const Duration(milliseconds: 250));
  }
}

/// Folds, unfolds or half closes the phone while the app is open.
Future<void> _fold(WidgetTester tester, Size size, {Rect? halfOpenAt}) async {
  tester.view
    ..physicalSize = size
    ..displayFeatures = [if (halfOpenAt != null) DisplayFeature(bounds: halfOpenAt, type: DisplayFeatureType.fold, state: DisplayFeatureState.postureHalfOpened)];
  await _settle(tester);
}

void main() {
  for (final (name, size) in const [('a flip phone', _flip), ('the cover screen of a flip phone', _flipCover), ('an unfolded phone', _book), ('a folded phone', _bookOuter), ('a narrow unfolded phone', _narrowBook), ('a small tablet', _smallTablet), ('a wide unfolded phone', _wideBook), ('a panel in Android XR', _xrPanel)]) {
    for (final page in _pages) {
      testWidgets('$page fits on $name', (tester) async {
        await _show(tester, TestPhone(shop: _busyShop(), session: anna), page, size);
        expect(tester.takeException(), isNull);
        await _close(tester);
      });
    }
  }

  for (final (name, size, fold) in const [('like a laptop', _flip, Rect.fromLTWH(0, 503, 412, 0)), ('like a book', _book, Rect.fromLTWH(425, 0, 0, 883))]) {
    for (final page in _pages) {
      testWidgets('$page survives being half open $name', (tester) async {
        await _show(tester, TestPhone(shop: _busyShop(), session: anna), page, size);
        await _fold(tester, size, halfOpenAt: fold);
        expect(tester.takeException(), isNull);
        await _fold(tester, _bookOuter);
        await _fold(tester, _book);
        expect(tester.takeException(), isNull);
        await _close(tester);
      });
    }
  }

  testWidgets('a wide window has the rail instead of the bar, and unfolding keeps the page where it was', (tester) async {
    await _show(tester, TestPhone(shop: _busyShop(), session: anna), '/?tab=shop', _bookOuter);
    expect(find.byType(ShopBottomBar), findsOneWidget);
    await tester.enterText(find.byType(TextField).first, 'shirts');
    await _settle(tester);
    await _fold(tester, _book);
    expect(find.byType(ShopBottomBar), findsNothing);
    expect(find.byType(SideRail), findsOneWidget);
    expect(find.widgetWithText(TextField, 'shirts'), findsOneWidget);
    await tester.tap(find.descendant(of: find.byType(SideRail), matching: find.text('Bag')));
    await _settle(tester);
    expect(find.text('Your bag'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await _close(tester);
  });

  testWidgets('filters stand beside the pieces where there is room', (tester) async {
    await _show(tester, TestPhone(shop: _busyShop(), session: anna), '/?tab=shop', _xrPanel);
    expect(find.byType(FilterPanel), findsOneWidget);
    await tester.tap(find.descendant(of: find.byType(FilterPanel), matching: find.text('M')).first);
    await _settle(tester);
    expect(find.text('Size M'), findsOneWidget);
    await _fold(tester, _bookOuter);
    expect(find.byType(FilterPanel), findsNothing);
    expect(find.text('Size M'), findsOneWidget);
    await _close(tester);
  });

  testWidgets('an unfolded phone shows the chosen order beside the list', (tester) async {
    await _show(tester, TestPhone(shop: _busyShop(), session: anna), '/orders', _book);
    expect(find.byType(OrderPage), findsOneWidget);
    expect(find.textContaining('Order RV-1'), findsOneWidget);
    await tester.tap(find.textContaining('number 3').first);
    await _settle(tester);
    expect(find.textContaining('Order RV-2'), findsOneWidget);
    await _close(tester);
  });

  testWidgets('half open like a laptop, the photo is above the fold and the buttons are below it', (tester) async {
    await _show(tester, TestPhone(shop: _busyShop(), session: anna), '/product/p1', _flip);
    await _fold(tester, _flip, halfOpenAt: const Rect.fromLTWH(0, 503, 412, 0));
    expect(tester.getRect(find.byType(Gallery)).bottom, lessThanOrEqualTo(503));
    expect(tester.getRect(find.text('Buy now')).top, greaterThan(503));
    await _close(tester);
  });

  testWidgets('half open like a book, nothing of a piece lies across the fold', (tester) async {
    await _show(tester, TestPhone(shop: _busyShop(), session: anna), '/product/p1', _book);
    await _fold(tester, _book, halfOpenAt: const Rect.fromLTWH(425, 0, 0, 883));
    expect(tester.getRect(find.byType(Gallery)).right, closeTo(425, .5));
    expect(tester.getRect(find.text('Buy now')).left, greaterThan(425));
    await _close(tester);
  });

  testWidgets('half open like a laptop, the open photo has its buttons and small photos below the fold', (tester) async {
    final shop = FakeShop(products: [productRow(1, more: {'images_json': ['https://example.com/a.jpg', 'https://example.com/b.jpg']})]);
    await _show(tester, TestPhone(shop: shop, session: anna), '/product/p1', _flip);
    await tester.tapAt(const Offset(206, 250));
    await _settle(tester);
    expect(find.byType(PhotoViewer), findsOneWidget);
    expect(find.text('1 / 2'), findsOneWidget);
    await _fold(tester, _flip, halfOpenAt: const Rect.fromLTWH(0, 503, 412, 0));
    final second = find.descendant(of: find.byType(PhotoViewer), matching: find.bySemanticsLabel('Photo 2'));
    expect(tester.getRect(second).top, greaterThan(503));
    await tester.tap(second);
    await _settle(tester);
    expect(find.text('2 / 2'), findsOneWidget);
    await _fold(tester, _flip);
    expect(find.text('2 / 2'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await _close(tester);
  });

  testWidgets('a narrow unfolded phone cuts off no button and no step of an order', (tester) async {
    await _show(tester, TestPhone(shop: _busyShop(), session: anna), '/product/p1', _narrowBook);
    final words = tester.renderObject<RenderParagraph>(find.descendant(of: find.text('Add to bag'), matching: find.byType(RichText)));
    expect(words.didExceedMaxLines, isFalse);
    expect(words.size.width, greaterThanOrEqualTo(words.getMaxIntrinsicWidth(double.infinity) - .5));
    await _close(tester);
    await _show(tester, TestPhone(shop: _busyShop(), session: anna), '/orders', _narrowBook);
    final step = tester.renderObject<RenderParagraph>(find.descendant(of: find.text('Confirmed').first, matching: find.byType(RichText)));
    // The phone's own letters are up to a tenth wider than the ones of this test.
    expect(step.constraints.maxWidth, greaterThan(step.getMinIntrinsicWidth(double.infinity) * 1.1));
    await _close(tester);
  });

  testWidgets('sheets open on the half with the hands', (tester) async {
    await _show(tester, TestPhone(shop: _busyShop(), session: anna), '/?tab=shop', _flip);
    await _fold(tester, _flip, halfOpenAt: const Rect.fromLTWH(0, 503, 412, 0));
    await tester.tap(find.byIcon(Icons.tune_rounded));
    await _settle(tester);
    expect(tester.getRect(find.byType(FilterPanel)).top, greaterThanOrEqualTo(503));
    await _close(tester);
  });

  testWidgets('a keyboard can open a tab and Escape goes back, a mouse shows what it points at', (tester) async {
    await _show(tester, TestPhone(shop: _busyShop(), session: anna), '/', _xrPanel);
    final mouse = await tester.createGesture(kind: PointerDeviceKind.mouse);
    await mouse.addPointer(location: Offset.zero);
    addTearDown(mouse.removePointer);
    await mouse.moveTo(tester.getCenter(find.descendant(of: find.byType(SideRail), matching: find.text('Bag'))));
    await _settle(tester);
    for (var step = 0; step < 40; step++) {
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      final focused = FocusManager.instance.primaryFocus?.context;
      if (focused != null && find.descendant(of: find.byElementPredicate((element) => element == focused), matching: find.byIcon(Icons.search_rounded)).evaluate().isNotEmpty) break;
    }
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await _settle(tester);
    expect(find.text('Search clothes, brands, colours'), findsOneWidget);
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await _settle(tester);
    expect(find.text('Search clothes, brands, colours'), findsNothing);
    expect(tester.takeException(), isNull);
    await _close(tester);
  });
}
