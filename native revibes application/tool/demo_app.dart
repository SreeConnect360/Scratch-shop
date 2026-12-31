import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:dio/io.dart';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:reevibes_native/app/app.dart';
import 'package:reevibes_native/core/config/app_config.dart';
import 'package:reevibes_native/core/network/api_client.dart';
import 'package:reevibes_native/core/services/payment.dart';
import 'package:reevibes_native/core/storage/local_store.dart';
import 'package:reevibes_native/core/storage/secure_store.dart';
import 'package:reevibes_native/core/utils/json.dart';
import 'package:reevibes_native/data/models/session.dart';
import 'package:reevibes_native/data/repositories/orders.dart';
import 'package:reevibes_native/data/repositories/providers.dart';
import 'package:reevibes_native/data/repositories/services.dart';
import 'package:reevibes_native/data/repositories/session.dart';

/// The app with the real catalogue and a made-up customer, for screenshots and for trying checkout, refunds and
/// tracking. Orders, payments and the account exist only in memory: nothing is written to the live shop.
///
///     flutter run -t tool/demo_app.dart
///
/// It is never part of a release, which starts at lib/main.dart.
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  // For films: --dart-define=SLOW=3 moves everything three times slower, so a recording has enough pictures to speed up.
  timeDilation = const int.fromEnvironment('SLOW', defaultValue: 1).toDouble();
  if (const bool.fromEnvironment('FRAMES')) SchedulerBinding.instance.addTimingsCallback(_countFrames);
  final shop = DemoShop();
  await shop.prepare();
  const session = Session(token: 'demo', userId: 'demo', firstName: 'Asha', lastName: 'Rao', email: 'asha@example.com');
  runApp(ProviderScope(
    overrides: [
      localStoreProvider.overrideWithValue(LocalStore.inMemory()),
      secureStoreProvider.overrideWithValue(MemorySecureStore()),
      savedOnPhoneProvider.overrideWithValue(SavedOnPhone(session: session, account: {'account': shop.account, 'synced': shop.account, 'unsaved': <String>[]})),
      apiProvider.overrideWith((ref) => ApiClient(
            readToken: () => ref.read(sessionProvider)?.token,
            onSessionEnded: (_) {},
            dio: Dio(BaseOptions(validateStatus: (_) => true))..httpClientAdapter = shop,
          )),
      paymentProvider.overrideWithValue(_DemoPayment()),
    ],
    child: const ShopApp(),
  ));
}

final List<FrameTiming> _frames = [];

/// With --dart-define=FRAMES=true in a profile build: how long pictures take while scrolling. 16 ms is 60 a second.
void _countFrames(List<FrameTiming> timings) {
  _frames.addAll(timings);
  if (_frames.length < 100) return;
  int at(List<Duration> times, double share) => (times..sort())[(times.length * share).floor()].inMicroseconds;
  final (build, raster) = ([for (final frame in _frames) frame.buildDuration], [for (final frame in _frames) frame.rasterDuration]);
  final late = _frames.where((frame) => frame.buildDuration.inMilliseconds > 16 || frame.rasterDuration.inMilliseconds > 16).length;
  debugPrint('FRAMES ${_frames.length}: build half ${at(build, .5)} µs, 90% ${at(build, .9)} µs, 99% ${at(build, .99)} µs; raster half ${at(raster, .5)} µs, 90% ${at(raster, .9)} µs; late $late');
  _frames.clear();
}

class _DemoPayment extends Payment {
  @override
  Future<PaymentProof?> collect({required ({String id, int amount, String currency}) order, required String description, required String name, required String email, required String phone}) async =>
      PaymentProof(paymentId: 'pay_demo', orderId: order.id, signature: 'demo');
}

class DemoShop implements HttpClientAdapter {
  /// Read from the live shop. Everything else is answered here.
  static const Set<String> _live = {'admin_product_catalog', 'homepage_layout', 'product_buckets', 'product_reviews', 'shop_coupons', 'shop_settings', 'best-sellers', 'delivery-estimate'};

  /// An example invoice, for instance one a backend test wrote: --dart-define=DEMO_INVOICE=http://127.0.0.1:9000/invoice-check.pdf
  static const String _invoice = String.fromEnvironment('DEMO_INVOICE');

  final IOHttpClientAdapter _internet = IOHttpClientAdapter();
  List<Json> _orders = [];
  double _topUp = 0;
  Json account = {};

  static String _daysAgo(int days, [int hours = 0]) => DateTime.now().toUtc().subtract(Duration(days: days, hours: hours)).toIso8601String();
  static String _dayFromNow(int days) => DateTime.now().add(Duration(days: days)).toIso8601String().substring(0, 10);

  static const Json _home = {'name': 'Asha Rao', 'phone': '9000000000', 'street': '12 Lake Road', 'city': 'Hyderabad', 'district': 'Hyderabad', 'state': 'Telangana', 'pincode': '500001'};
  static const Json _work = {'name': 'Asha Rao', 'phone': '9000000000', 'street': '4 MG Road', 'city': 'Bengaluru', 'district': 'Bengaluru', 'state': 'Karnataka', 'pincode': '560001'};

  Future<void> prepare() async {
    final reply = await (Dio(BaseOptions(headers: {'apikey': AppConfig.databasePublicKey}))).get<Object?>('${AppConfig.databaseUrl}/admin_product_catalog?select=id,name,house,price,image&id=like.rv-*&order=id');
    final pieces = {for (final row in Read.maps(reply.data)) Read.text(row['id']): row};
    Json line(String id, String size, [int qty = 1]) {
      final row = pieces[id] ?? pieces.values.first;
      return {'productId': row['id'], 'name': row['name'], 'house': row['house'], 'price': '₹${row['price']}', 'image': row['image'], 'qty': qty, 'selectedSize': size};
    }

    num cost(List<Json> lines) => lines.fold<num>(0, (sum, line) => sum + num.parse((line['price'] as String).substring(1)) * (line['qty'] as int));
    Json order(String id, String status, List<Json> lines, Json more) => {'id': id, 'status': status, 'itemsJson': lines, 'total': cost(lines), 'deliverTo': _home, 'paymentMethod': 'Razorpay', 'paymentStatus': 'Paid', ...more};
    Json event(String title, String at, [String place = '']) => {'title': title, 'at': at, 'place': place};

    final [shipped, cancelled, credited, delivered] = [[line('rv-w-09', 'M'), line('rv-w-01', 'S')], [line('rv-m-03', 'L')], [line('rv-w-06', 'M')], [line('rv-m-05', '32')]];
    _orders = [
      order('RV-104821', 'Out for Delivery', shipped, {
        'placedAt': _daysAgo(4), 'expectedDate': _dayFromNow(0), 'courierPartner': 'Delhivery', 'trackingNumber': '1490812345678', 'trackingUrl': 'https://www.delhivery.com/track-v2/package/1490812345678', //
        'razorpayAmountPaid': cost(shipped), 'paymentDetail': 'UPI (asha@bank)', //
        'events': [event('Out for delivery', _daysAgo(0, 2), 'Hyderabad'), event('Reached the delivery centre', _daysAgo(0, 9), 'Hyderabad'), event('On the way', _daysAgo(2), 'Bengaluru'), event('Picked up', _daysAgo(3), 'Bengaluru')],
      }),
      order('RV-104507', 'Cancelled', cancelled, {
        'placedAt': _daysAgo(6), 'cancelReason': 'This size is sold out. We are sorry.', 'razorpayAmountPaid': cost(cancelled), 'paymentDetail': 'UPI (asha@bank)', //
        'refund': {'status': 'Processing', 'amount': cost(cancelled), 'to': 'UPI (asha@bank)', 'reference': 'rfnd_demo', 'startedAt': _daysAgo(1)}, //
      }),
      order('RV-103990', 'Cancelled', credited, {
        'placedAt': _daysAgo(12), 'cancelReason': 'I changed my mind', 'walletAmountUsed': cost(credited), 'paymentMethod': 'ReeVibes Wallet', //
        'refund': {'status': 'Completed', 'amount': cost(credited), 'to': 'ReeVibes Wallet', 'startedAt': _daysAgo(11), 'doneAt': _daysAgo(11)}, //
      }),
      order('RV-103655', 'Delivered', delivered, {'placedAt': _daysAgo(9), 'deliveredAt': _daysAgo(3), 'razorpayAmountPaid': cost(delivered), 'paymentDetail': 'Visa card ending 1111'}),
    ];
    account = {
      'id': 'demo', 'first_name': 'Asha', 'last_name': 'Rao', 'email': 'asha@example.com', 'phone': '+91 9000000000', 'country': 'India', 'wallet_balance': 650, //
      'cart': [line('rv-w-10', 'M'), line('rv-m-01', 'L', 2)], 'wishlist': ['rv-w-03', 'rv-w-09', 'rv-m-06', 'rv-w-06'], //
      'notifications': [{'id': 'n1', 'title': 'Out for delivery', 'body': 'Order RV-104821 arrives today.', 'createdAt': DateTime.now().millisecondsSinceEpoch, 'link': '/orders/RV-104821'}],
      'addresses': [jsonEncode(_home), jsonEncode(_work)],
    };
  }

  @override
  void close({bool force = false}) => _internet.close(force: force);

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    final path = options.uri.path;
    if (options.method == 'GET' && _live.contains(options.uri.pathSegments.last)) {
      final live = options.copyWith(headers: {if (path.contains('/rest/v1/')) 'apikey': AppConfig.databasePublicKey});
      // Only pieces of the shop's own brand, so that no other brand's name or photo gets into an advert.
      if (path.endsWith('/admin_product_catalog')) live.queryParameters = {...live.queryParameters, 'and': '(id.like.rv-*)'};
      return _internet.fetch(live, null, cancelFuture);
    }
    if (path.endsWith('/invoice.pdf') && _invoice.isNotEmpty) return _internet.fetch(options.copyWith(baseUrl: '', path: _invoice, queryParameters: const {}, headers: const {}), null, cancelFuture);
    final body = options.data is String ? jsonDecode(options.data as String) : null;
    return ResponseBody.fromString(jsonEncode(_answer(options.method, path, body)), 200, headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    });
  }

  Object? _answer(String method, String path, Object? body) {
    final sent = Read.map(body);
    switch ((method, path)) {
      case ('GET', _) when path.endsWith('/customer_accounts'):
        return [account];
      case ('PATCH', _) when path.endsWith('/customer_accounts'):
        account = {...account, ...sent};
        return [account];
      case ('GET', '/api/orders'):
        return _orders;
      case ('GET', _):
        return const <Object>[];
      case ('POST', '/api/create-order'):
        return {'order_id': 'order_demo', 'amount': sent['amount'], 'currency': 'INR'};
      case ('POST', '/api/wallet/topup'):
        _topUp = Read.number(sent['amount']);
        return {'orderId': 'topup_demo', 'amount': _topUp * 100, 'currency': 'INR'};
      case ('POST', '/api/wallet/topup/confirm'):
        account = {...account, 'wallet_balance': Read.number(account['wallet_balance']) + _topUp};
        return {'walletBalance': account['wallet_balance']};
      case ('POST', '/api/orders'):
        final order = {
          'id': 'RV-105${_orders.length}12', 'status': 'Processing', 'itemsJson': sent['itemsJson'], 'total': sent['total'], 'placedAt': _daysAgo(0), 'deliverTo': sent['deliverTo'], //
          'walletAmountUsed': sent['walletAmountUsed'], 'razorpayAmountPaid': sent['razorpayAmountPaid'], 'paymentMethod': sent['paymentMethod'] ?? (Read.number(sent['walletAmountUsed']) > 0 ? 'ReeVibes Wallet' : 'Razorpay'), 'expectedDate': _dayFromNow(5), //
        };
        account = {...account, 'wallet_balance': Read.number(account['wallet_balance']) - Read.number(sent['walletAmountUsed'])};
        _orders = [order, ..._orders];
        return order;
      case ('POST', _) when path.endsWith('/cancel'):
        final id = path.split('/').reversed.elementAt(1);
        _orders = [
          for (final order in _orders)
            order['id'] != id ? order : {...order, 'status': 'Cancelled', 'cancelReason': sent['reason'], 'refund': {'status': 'Processing', 'amount': order['total'], 'to': 'UPI (asha@bank)', 'startedAt': _daysAgo(0)}},
        ];
        return _orders.firstWhere((order) => order['id'] == id);
      case ('POST', _) when path.endsWith('/refresh'):
        return _orders.firstWhere((order) => path.contains(order['id'] as String), orElse: () => {});
    }
    return const <String, Object?>{};
  }
}
