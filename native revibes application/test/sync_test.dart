import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:reevibes_native/core/errors/app_problem.dart';
import 'package:reevibes_native/core/storage/secure_store.dart';
import 'package:reevibes_native/core/utils/json.dart';
import 'package:reevibes_native/data/models/address.dart';
import 'package:reevibes_native/data/models/bag_line.dart';
import 'package:reevibes_native/data/repositories/catalog.dart';
import 'package:reevibes_native/data/repositories/customer.dart';
import 'package:reevibes_native/data/repositories/feed.dart';
import 'package:reevibes_native/data/repositories/orders.dart';
import 'package:reevibes_native/data/repositories/session.dart';
import 'package:reevibes_native/data/rules/merge_changes.dart';

import 'support/fake_shop.dart';

/// Quick changes are gathered before they are sent, so this waits for the result, and longer on a busy computer.
Future<void> _until(bool Function() isDone) async {
  final watch = Stopwatch()..start();
  while (!isDone() && watch.elapsed < const Duration(seconds: 10)) {
    await Future<void>.delayed(const Duration(milliseconds: 50));
  }
}

/// The last changes are still being written after a test has seen what it wanted.
Future<void> _quiet(FakeShop shop) async {
  for (var seen = -1; seen != shop.requests.length;) {
    seen = shop.requests.length;
    await Future<void>.delayed(const Duration(milliseconds: 250));
  }
}

List<Object?> _idsIn(FakeShop shop) => [for (final line in Read.maps(shop.account['cart'])) line['productId']];

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  ({FakeShop shop, TestPhone phone, ProviderContainer app}) start({bool isSignedIn = true}) {
    final shop = FakeShop();
    shop.account = {...shop.account, 'cart': [lineRow(1)]};
    final phone = TestPhone(shop: shop, session: isSignedIn ? anna : null);
    final app = phone.open();
    addTearDown(() async {
      await _quiet(shop);
      app.dispose();
    });
    app.read(customerProvider);
    return (shop: shop, phone: phone, app: app);
  }

  test('a piece added here and one added on the website are both kept', () async {
    final (:shop, phone: _, :app) = start();
    shop.account = {...shop.account, 'cart': [lineRow(2), lineRow(1)]};
    app.read(customerProvider.notifier).addToBag(BagLine.fromJson(lineRow(3))!);
    await _until(() => _idsIn(shop).length == 3 && app.read(customerProvider).bag.length == 3);
    expect(_idsIn(shop), unorderedEquals(['p1', 'p2', 'p3']));
    expect(app.read(customerProvider).bag.map((line) => line.productId), unorderedEquals(['p1', 'p2', 'p3']));
  });

  test('a request that fails once is asked for again, and one missing part does not mean offline', () async {
    final (:shop, phone: _, :app) = start();
    shop.hiccups['admin_product_catalog'] = 1;
    await app.read(catalogProvider.notifier).refresh();
    expect(app.read(catalogProvider).products, hasLength(8));
    expect(app.read(reachableProvider), isTrue);
    shop.hiccups['product_reviews'] = 99;
    await app.read(catalogProvider.notifier).refresh();
    expect(app.read(reachableProvider), isTrue);
    shop.isOffline = true;
    await app.read(catalogProvider.notifier).refresh();
    expect(app.read(reachableProvider), isFalse);
  });

  test('a piece removed on the website leaves the app', () async {
    final (:shop, phone: _, :app) = start();
    shop.account = {...shop.account, 'cart': <Json>[], 'wallet_balance': 750};
    await app.read(customerProvider.notifier).refresh();
    expect(app.read(customerProvider).bag, isEmpty);
    expect(app.read(customerProvider).wallet, 750);
  });

  test('changes made offline are kept on the phone and sent later', () async {
    final (:shop, :phone, :app) = start();
    shop.isOffline = true;
    app.read(customerProvider.notifier).toggleWish('p5');
    await _until(() => phone.secure.values[SecureStore.account] != null && Read.texts(Read.map(phone.secure.values[SecureStore.account])['unsaved']).isNotEmpty);
    expect(shop.account['wishlist'], isEmpty);
    expect(Read.map(phone.secure.values[SecureStore.account])['unsaved'], ['wishlist']);
    shop.isOffline = false;
    await app.read(customerProvider.notifier).refresh();
    expect(shop.account['wishlist'], ['p5']);
  });

  test('the bag of a guest joins the saved one at sign-in', () async {
    final (:shop, phone: _, :app) = start(isSignedIn: false);
    app.read(customerProvider.notifier).addToBag(BagLine.fromJson(lineRow(4))!);
    await app.read(sessionProvider.notifier).signIn('anna@example.com', 'right-word');
    await _until(() => _idsIn(shop).length == 2 && app.read(customerProvider).profile.firstName.isNotEmpty);
    expect(_idsIn(shop), ['p1', 'p4']);
    expect(app.read(customerProvider).profile.firstName, 'Anna');
  });

  test('a sign-in without its account does not count', () async {
    final (:shop, phone: _, :app) = start(isSignedIn: false);
    shop.isOffline = true;
    await expectLater(app.read(sessionProvider.notifier).signIn('anna@example.com', 'right-word'), throwsA(isA<AppProblem>()));
    expect(app.read(sessionProvider), isNull);
  });

  test("an admin's new price reaches the bag", () async {
    final (:shop, phone: _, :app) = start();
    await app.read(catalogProvider.notifier).refresh();
    expect(app.read(bagProvider).single.price, 1000);
    shop.products = [for (final row in shop.products) row['id'] == 'p1' ? {...row, 'price': 800} : row];
    await app.read(catalogProvider.notifier).refresh();
    expect(app.read(bagProvider).single.price, 800);
    shop.products = [for (final row in shop.products) row['id'] == 'p1' ? {...row, 'visibility': 'HIDDEN'} : row];
    await app.read(catalogProvider.notifier).refresh();
    expect(app.read(bagProvider).single.unavailable, isNotNull);
  });

  test('a paid order is recorded later, once', () async {
    final (:shop, :phone, :app) = start();
    final draft = OrderDraft(lines: [BagLine.fromJson(lineRow(1))!], address: const Address(name: 'Anna', city: 'Pune'), total: 1000, payment: OrderPayment.online);
    shop.refusedOrders = 3;
    await expectLater(app.read(orderDeskProvider).place(draft, const PaymentProof(paymentId: 'pay_1', orderId: 'o', signature: 's')), throwsA(isA<PaidButNotRecorded>()));
    expect((await app.read(orderDeskProvider).recover())?.id, 'RV-1');
    expect(phone.secure.values[SecureStore.paidOrder], isNull);
    expect(await app.read(orderDeskProvider).recover(), isNull);
  });

  test("someone else's orders are never shown", () async {
    final (:shop, phone: _, :app) = start();
    shop.orders = [{'id': 'RV-1', 'status': 'Shipped', 'itemsJson': [lineRow(1)], 'total': 1000}];
    await app.read(ordersProvider.notifier).refresh();
    expect(app.read(ordersProvider).orders, hasLength(1));
    await app.read(sessionProvider.notifier).signOut();
    expect(app.read(ordersProvider).orders, isEmpty);
    expect(app.read(customerProvider).bag, isEmpty);
  });

  test('messages are unread until the list was opened, and can be removed', () async {
    final (:shop, phone: _, :app) = start();
    final now = DateTime.now().toUtc();
    shop.messages = [
      {'id': 'm1', 'kind': 'new', 'title': 'New pieces', 'created_at': now.subtract(const Duration(hours: 1)).toIso8601String(), 'link': '/categories?tag=New'},
      {'id': 'm2', 'kind': 'new', 'title': 'Long ago', 'created_at': now.subtract(const Duration(days: 60)).toIso8601String()},
    ];
    await app.read(feedStateProvider.notifier).refresh();
    expect(app.read(feedProvider).map((item) => item.id), ['m1']);
    expect(app.read(feedProvider).single.isUnread, isTrue);
    app.read(feedStateProvider.notifier).markRead();
    expect(app.read(feedProvider).single.isUnread, isFalse);
    app.read(feedStateProvider.notifier).dismiss(['m1']);
    expect(app.read(feedProvider), isEmpty);
  });

  test('joining two sets of changes', () {
    List<String> join(List<String> base, List<String> local, List<String> remote) => mergeChanges(base: base, local: local, remote: remote, keyOf: (entry) => entry[0], contentOf: (entry) => entry);
    expect(join(['a1', 'b1'], ['a1'], ['a1', 'b1', 'c1']), unorderedEquals(['a1', 'c1']));
    expect(join(['a1'], ['a2'], ['a3']), ['a2']);
    expect(join(['a1'], ['a1'], []), isEmpty);
  });
}
