import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:permission_handler/permission_handler.dart';
import 'package:reevibes_native/core/network/api_client.dart';
import 'package:reevibes_native/core/services/payment.dart';
import 'package:reevibes_native/core/services/phone.dart';
import 'package:reevibes_native/core/services/push_messages.dart';
import 'package:reevibes_native/core/storage/local_store.dart';
import 'package:reevibes_native/core/storage/secure_store.dart';
import 'package:reevibes_native/core/utils/json.dart';
import 'package:reevibes_native/data/models/session.dart';
import 'package:reevibes_native/data/repositories/orders.dart';
import 'package:reevibes_native/data/repositories/providers.dart';
import 'package:reevibes_native/data/repositories/services.dart';
import 'package:reevibes_native/data/repositories/session.dart';

const Session anna = Session(token: 'token-of-anna', userId: 'u1', firstName: 'Anna', lastName: 'Rao', email: 'anna@example.com');

Json productRow(int index, {double price = 1000, Map<String, int> stock = const {'S': 3, 'M': 5, 'L': 0}, Json more = const {}}) => {
      'id': 'p$index', 'slug': 'piece-$index', 'name': 'A linen shirt with a rather long name number $index', 'house': 'Maison $index', 'brand': 'Maison $index', //
      'price': price, 'original_price': price * 2, 'discount': 50, 'images': <String>[], 'category': index.isEven ? 'Shirts' : 'Jeans', //
      'gender': index.isEven ? 'Men' : 'Women', 'tag': 'New', 'sizes': ['S', 'M', 'L'], 'stock_per_size_json': stock, //
      'status': 'PUBLISHED', 'visibility': 'VISIBLE', 'color': 'Blue', 'material': 'Linen', 'description': 'Light and cool.', //
      'created_at': '2026-12-${(index + 1).toString().padLeft(2, '0')}T10:00:00Z', ...more, //
    };

Json lineRow(int product, {String size = 'M', int qty = 1, int price = 1000}) =>
    {'productId': 'p$product', 'name': 'A linen shirt with a rather long name number $product', 'house': 'Maison $product', 'price': '₹$price', 'image': '', 'qty': qty, 'selectedSize': size};

/// The shop's server and database, in memory. Every request is written down.
class FakeShop implements HttpClientAdapter {
  FakeShop({List<Json>? products}) : products = products ?? [for (var index = 0; index < 8; index++) productRow(index)];

  List<Json> products;
  List<Json> coupons = [
    {'code': 'SAVE10', 'discount': 10, 'type': 'percentage', 'expiry_date': 'unlimited', 'usage_limit': -1, 'active': true},
  ];
  List<Json> messages = [];
  Json contact = {'email': 'help@example.com', 'phone': '+91 9000000001', 'address': '1 Shop Street, Pune'};
  Json account = {
    'id': 'u1', 'first_name': 'Anna', 'last_name': 'Rao', 'email': 'anna@example.com', 'phone': '+91 9876543210', 'country': 'India', 'wallet_balance': 500, //
    'cart': <Json>[], 'wishlist': <String>[], 'notifications': <Json>[], //
    'addresses': ['{"name":"Anna Rao","phone":"9876543210","street":"12 Lake Road","city":"Pune","district":"Pune","state":"Maharashtra","pincode":"411001"}'],
  };
  List<Json> orders = [];
  List<Json> returns = [];
  List<Json> purchases = [];

  double _topUp = 0;

  bool isOffline = false;

  /// Parts of addresses that do not answer, and how often.
  final Map<String, int> hiccups = {};

  /// How many of the next attempts to record an order fail.
  int refusedOrders = 0;
  final List<({String method, String path, Object? body})> requests = [];

  Iterable<Object?> bodiesOf(String method, String path) => requests.where((entry) => entry.method == method && entry.path.endsWith(path)).map((entry) => entry.body);

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    if (isOffline) throw DioException.connectionError(requestOptions: options, reason: 'No network');
    final path = options.uri.path;
    for (final MapEntry(:key, value: left) in hiccups.entries.toList()) {
      if (left == 0 || !path.endsWith(key)) continue;
      hiccups[key] = left - 1;
      throw DioException.connectionError(requestOptions: options, reason: 'A hiccup');
    }
    final body = options.data is String ? jsonDecode(options.data as String) : null;
    requests.add((method: options.method, path: path, body: body));
    if (path.endsWith('/invoice.pdf')) {
      // The real server refuses to send a PDF to someone who asks for something else.
      final isFine = options.headers['Accept'] == 'application/pdf';
      return ResponseBody.fromBytes(isFine ? [37, 80, 68, 70] : const [], isFine ? 200 : 406);
    }
    final (status, answer) = path.contains('/rest/v1/') ? (200, _table(options.method, path.split('/').last, body)) : _server(options.method, path, body);
    return ResponseBody.fromString(jsonEncode(answer), status, headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    });
  }

  Object? _table(String method, String table, Object? body) {
    if (method == 'PATCH' && table == 'customer_accounts') {
      account = {...account, ...Read.map(body)};
      return [account];
    }
    if (method != 'GET') return const <Object>[];
    return switch (table) {
      'admin_product_catalog' => products,
      'shop_coupons' => coupons,
      'customer_accounts' => [account],
      'shop_notifications' => messages,
      'shop_settings' => [{'value': contact}],
      _ => const <Object>[],
    };
  }

  (int, Object?) _server(String method, String path, Object? body) {
    final sent = Read.map(body);
    switch ((method, path)) {
      case ('POST', '/api/auth/signin') when sent['password'] == 'right-word':
        return (200, anna.toJson());
      case ('POST', '/api/auth/signin'):
        return (401, {'message': 'Wrong email or password.'});
      case ('GET', '/api/orders'):
        return (200, orders);
      case ('GET', '/api/returns'):
        return (200, returns);
      case ('GET', '/api/reviews/mine'):
        return (200, purchases);
      case ('POST', '/api/wallet/topup'):
        _topUp = Read.number(sent['amount']);
        return (200, {'orderId': 'topup_1', 'amount': _topUp * 100, 'currency': 'INR'});
      case ('POST', '/api/wallet/topup/confirm'):
        account = {...account, 'wallet_balance': Read.number(account['wallet_balance']) + _topUp};
        return (200, {'walletBalance': account['wallet_balance']});
      case ('POST', '/api/create-order'):
        return (200, {'order_id': 'pay_1', 'amount': sent['amount'], 'currency': 'INR'});
      case ('POST', '/api/orders'):
        if (refusedOrders-- > 0) return (503, {'message': 'Busy.'});
        final order = {'id': 'RV-1', 'status': 'Processing', 'itemsJson': sent['itemsJson'], 'total': sent['total'], 'placedAt': '2026-12-28T08:00:00Z', 'walletAmountUsed': sent['walletAmountUsed'], 'razorpayAmountPaid': sent['razorpayAmountPaid']};
        orders = [order, ...orders];
        return (200, order);
      case ('POST', _) when path.endsWith('/cancel'):
        orders = [for (final order in orders) {...order, 'status': 'Cancelled', 'cancelReason': sent['reason'], 'refund': {'status': 'Processing', 'amount': order['razorpayAmountPaid'], 'to': 'UPI (anna@bank)'}}];
        return (200, orders.first);
      case ('POST', _) when path.endsWith('/refresh'):
        return (200, path.contains('returns') ? returns.first : orders.first);
      case ('GET', '/api/products/best-sellers'):
        return (200, ['p1', 'p0']);
    }
    return (200, const <String, Object?>{});
  }
}

/// Answers a payment without opening Razorpay. [pays] false stands for a customer who closes the sheet.
class FakePayment extends Payment {
  bool pays = true;
  final List<String> descriptions = [];

  @override
  Future<PaymentProof?> collect({required ({String id, int amount, String currency}) order, required String description, required String name, required String email, required String phone}) async {
    descriptions.add(description);
    return pays ? PaymentProof(paymentId: 'pay_77', orderId: order.id, signature: 'signed') : null;
  }
}

/// One white dot for a page, and a list of what was saved.
class FakeDocuments extends Documents {
  final List<String> saved = [];

  @override
  Future<List<Uint8List>> pages(Uint8List file, {required int width}) async => [
        base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),
      ];

  @override
  Future<String?> save(Uint8List file, {required String name}) async {
    saved.add(name);
    return 'content://downloads/1';
  }

  @override
  Future<void> open(String place) async {}
}

class FakeScreen extends PhoneScreen {
  bool? keys;
  final List<bool> calls = [];

  @override
  Future<bool?> hasKeys() async => keys;

  @override
  Future<void> protect({required bool isOn}) async => calls.add(isOn);
}

class FakePush extends PushMessages {
  @override
  Future<void> listen({required void Function(String link) onOpen, required void Function() onArrive}) async {}

  @override
  Future<PermissionStatus> get permission async => PermissionStatus.granted;

  @override
  Future<String?> address() async => null;
}

class FakeLinks extends OpenedLinks {
  @override
  Future<String?> listen(void Function(String link) onOpen) async => null;
}

class FakeOnline extends OnlineStatus {
  @override
  bool build() => true;

  @override
  Future<bool> check() async => state;

  void change(bool isOnline) => state = isOnline;
}

/// Everything the app needs, without a phone or the internet.
class TestPhone {
  TestPhone({FakeShop? shop, this.session, LocalStore? store}) : shop = shop ?? FakeShop(), store = store ?? LocalStore.inMemory();

  final FakeShop shop;
  final Session? session;
  final LocalStore store;
  final MemorySecureStore secure = MemorySecureStore();
  final FakePayment payment = FakePayment();
  final FakeDocuments documents = FakeDocuments();
  final FakeScreen screen = FakeScreen();

  List<Override> get overrides => [
        localStoreProvider.overrideWithValue(store),
        secureStoreProvider.overrideWithValue(secure),
        savedOnPhoneProvider.overrideWithValue(SavedOnPhone(session: session, account: session == null ? null : {'account': shop.account, 'synced': shop.account, 'unsaved': <String>[]})),
        apiProvider.overrideWith((ref) => ApiClient(
              readToken: () => ref.read(sessionProvider)?.token,
              onSessionEnded: (token) => ref.read(sessionProvider.notifier).end(token),
              dio: Dio(BaseOptions(validateStatus: (_) => true))..httpClientAdapter = shop,
            )),
        onlineProvider.overrideWith(FakeOnline.new),
        paymentProvider.overrideWithValue(payment),
        documentsProvider.overrideWithValue(documents),
        phoneScreenProvider.overrideWithValue(screen),
        pushMessagesProvider.overrideWithValue(FakePush()),
        openedLinksProvider.overrideWithValue(FakeLinks()),
      ];

  ProviderContainer open() => ProviderContainer(overrides: overrides);
}
