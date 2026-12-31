import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/app_problem.dart';
import '../../core/storage/secure_store.dart';
import '../../core/utils/json.dart';
import '../models/address.dart';
import '../models/bag_line.dart';
import '../models/coupon.dart';
import '../models/order.dart';
import 'customer.dart';
import 'providers.dart';
import 'session.dart';

class MyOrders {
  const MyOrders({this.orders = const [], this.returns = const [], this.purchases = const [], this.isLoaded = false, this.isLoading = false, this.problem});

  final List<Order> orders;
  final List<ReturnRequest> returns;
  final List<Purchase> purchases;

  /// Whether there is anything to show, from the server or from the last visit.
  final bool isLoaded;
  final bool isLoading;
  final AppProblem? problem;

  Order? orderOf(String id) => orders.where((order) => order.id == id).firstOrNull;
  Purchase? purchaseOf(String productId) => purchases.where((entry) => entry.productId == productId).firstOrNull;
}

final NotifierProvider<OrdersNotifier, MyOrders> ordersProvider = NotifierProvider(OrdersNotifier.new);

class OrdersNotifier extends Notifier<MyOrders> {
  static const String _orders = '/api/orders';
  static const String _returns = '/api/returns';

  Object? _ordersJson;
  Object? _returnsJson;
  Object? _purchasesJson;
  int _latest = 0;

  @override
  MyOrders build() {
    // Someone else's orders must never be shown, so a new sign-in starts empty.
    final userId = ref.watch(sessionProvider.select((session) => session?.userId));
    final saved = Read.map(ref.read(savedOnPhoneProvider).orders);
    _latest++;
    if (userId == null || saved['userId'] != userId) {
      _ordersJson = _returnsJson = _purchasesJson = null;
      return const MyOrders();
    }
    _ordersJson = saved['orders'];
    _returnsJson = saved['returns'];
    _purchasesJson = saved['purchases'];
    return _read();
  }

  MyOrders _read() => MyOrders(
        orders: [for (final json in Read.maps(_ordersJson)) Order.fromJson(json)],
        returns: [for (final json in Read.maps(_returnsJson)) ReturnRequest.fromJson(json)],
        purchases: [for (final json in Read.maps(_purchasesJson)) Purchase.fromJson(json)],
        isLoaded: true,
      );

  Future<void> refresh() async {
    final userId = ref.read(sessionProvider)?.userId;
    if (userId == null) return;
    final round = ++_latest;
    final now = state;
    state = MyOrders(orders: now.orders, returns: now.returns, purchases: now.purchases, isLoaded: now.isLoaded, isLoading: true);
    final api = ref.read(apiProvider);
    try {
      final [orders, returns, purchases] = await Future.wait([api.get(_orders), api.get(_returns), api.get('/api/reviews/mine')]);
      if (round != _latest) return;
      _ordersJson = orders;
      _returnsJson = returns;
      _purchasesJson = purchases;
      state = _read();
      unawaited(_keep(userId));
    } on AppProblem catch (problem) {
      if (round != _latest) return;
      state = MyOrders(orders: now.orders, returns: now.returns, purchases: now.purchases, isLoaded: now.isLoaded, problem: problem);
    }
  }

  Future<void> _keep(String userId) =>
      ref.read(secureStoreProvider).write(SecureStore.orders, {'userId': userId, 'orders': _ordersJson, 'returns': _returnsJson, 'purchases': _purchasesJson});

  /// Puts one changed entry in its list.
  static List<Object?> _put(Object? list, Object? changed) {
    final id = Read.map(changed)['id'];
    return [for (final entry in Read.maps(list)) entry['id'] == id ? changed : entry];
  }

  void _show() {
    final userId = ref.read(sessionProvider)?.userId;
    if (userId == null) return;
    _latest++;
    state = _read();
    unawaited(_keep(userId));
  }

  Future<void> cancel(String id, {required String reason, required String note}) async {
    final changed = await ref.read(apiProvider).post('$_orders/${Uri.encodeComponent(id)}/cancel', {'reason': reason, 'note': note});
    _ordersJson = _put(_ordersJson, changed);
    _show();
    unawaited(ref.read(customerProvider.notifier).refresh());
  }

  /// Asks the courier where the parcel is now.
  Future<void> refreshOrder(String id) async {
    _ordersJson = _put(_ordersJson, await ref.read(apiProvider).post('$_orders/${Uri.encodeComponent(id)}/refresh'));
    _show();
  }

  Future<void> refreshReturn(String id) async {
    _returnsJson = _put(_returnsJson, await ref.read(apiProvider).post('$_returns/${Uri.encodeComponent(id)}/refresh'));
    _show();
  }

  Future<void> askForReturn({required Order order, required BagLine line, required int qty, required String reason, required String comment, required List<String> photos, required bool toWallet}) async {
    await ref.read(apiProvider).post(_returns, {
      'orderId': order.id,
      'productId': line.productId,
      'productName': line.name,
      'selectedSize': line.selectedSize,
      'qty': qty,
      'reason': reason,
      'comment': comment,
      'photos': photos,
      'refundMethod': toWallet ? 'ReeVibes Wallet' : 'Original Payment Method',
    });
    unawaited(refresh());
  }

  Future<void> saveReview({required String productId, required int rating, required String comment, required List<String> photos}) async {
    await ref.read(apiProvider).post('/api/reviews', {'productId': productId, 'rating': rating, 'comment': comment, 'photos': photos});
    unawaited(refresh());
  }

  Future<String> invoice(String id) => ref.read(apiProvider).page('$_orders/${Uri.encodeComponent(id)}/print-invoice');
}

/// What Razorpay hands over after a payment. Only the server can tell whether it is genuine.
class PaymentProof {
  const PaymentProof({required this.paymentId, required this.orderId, required this.signature});
  final String paymentId;
  final String orderId;
  final String signature;
}

/// How the whole order is paid; it is never split.
enum OrderPayment { online, wallet, cash }

/// Everything the server needs to record an order.
class OrderDraft {
  const OrderDraft({required this.lines, required this.address, required this.total, required this.payment, this.coupon});

  /// The server's word for it.
  static const String _cash = 'Cash on Delivery (COD)';

  final List<BagLine> lines;
  final Address address;
  final double total;
  final OrderPayment payment;
  final Coupon? coupon;

  double get fromWallet => payment == OrderPayment.wallet ? total : 0;
  double get toPay => payment == OrderPayment.online ? total : 0;
  String get itemsJson => jsonEncode([for (final line in lines) line.toJson()]);

  Json toJson(PaymentProof? proof) => {
        'itemsJson': itemsJson,
        'address': address.forOrder,
        'deliverTo': address.toFields(),
        if (payment == OrderPayment.cash) 'paymentMethod': _cash,
        'total': total,
        'walletAmountUsed': fromWallet,
        'razorpayAmountPaid': toPay,
        'razorpayOrderId': proof?.orderId,
        'razorpayPaymentId': proof?.paymentId,
        'razorpaySignature': proof?.signature,
        'appliedCoupon': coupon?.code,
      };
}

/// Raised when money left the customer's account but the server has not recorded the order yet.
class PaidButNotRecorded implements Exception {
  const PaidButNotRecorded(this.paymentId);
  final String paymentId;
}

final Provider<OrderDesk> orderDeskProvider = Provider(OrderDesk.new);

/// Turns a bag into an order. An order exists only once the server says so.
class OrderDesk {
  OrderDesk(this._ref);

  static const int _attempts = 3;
  static const Duration _pause = Duration(milliseconds: 1500);
  static const int _paisePerRupee = 100;

  final Ref _ref;
  bool _isRecovering = false;

  /// The server works out the amount again from its own prices and refuses a wrong one.
  Future<({String id, int amount, String currency})> startPayment(OrderDraft draft) async {
    final reply = Read.map(await _ref.read(apiProvider).post('/api/create-order', {
      'amount': (draft.toPay * _paisePerRupee).round(),
      'currency': 'INR',
      'itemsJson': draft.itemsJson,
      'appliedCoupon': draft.coupon?.code,
    }));
    final id = Read.text(reply['order_id']);
    if (id.isEmpty) throw const AppProblem('The payment could not start. Nothing was charged. Please try again.');
    return (id: id, amount: Read.whole(reply['amount']), currency: Read.text(reply['currency'], 'INR'));
  }

  Future<Order> place(OrderDraft draft, [PaymentProof? proof]) async {
    final body = draft.toJson(proof);
    if (proof == null) return _record(body);
    // Kept until the server confirms, so a dead battery right after paying loses nothing.
    final session = _ref.read(sessionProvider);
    final store = _ref.read(secureStoreProvider);
    await store.write(SecureStore.paidOrder, {'userId': session?.userId, 'order': body});
    for (var attempt = 1; ; attempt++) {
      try {
        final order = await _record(body);
        await store.write(SecureStore.paidOrder, null);
        return order;
      } on AppProblem catch (problem) {
        debugPrint('Recording a paid order, attempt $attempt: ${problem.message}');
        if (attempt == _attempts) throw PaidButNotRecorded(proof.paymentId);
        await Future<void>.delayed(_pause * attempt);
      }
    }
  }

  Future<Order> _record(Json body) async => Order.fromJson(Read.map(await _ref.read(apiProvider).post('/api/orders', body)));

  /// Sends a paid order that could not be recorded earlier. The server records a payment only once.
  /// Answers the order when that worked now.
  Future<Order?> recover() async {
    if (_isRecovering) return null;
    _isRecovering = true;
    try {
      final saved = Read.map(await _ref.read(secureStoreProvider).read(SecureStore.paidOrder));
      if (saved.isEmpty || saved['userId'] != _ref.read(sessionProvider)?.userId) return null;
      final order = await _record(Read.map(saved['order']));
      await _ref.read(secureStoreProvider).write(SecureStore.paidOrder, null);
      return order;
    } on AppProblem catch (problem) {
      debugPrint('A paid order is still waiting: ${problem.message}');
      return null;
    } finally {
      _isRecovering = false;
    }
  }
}
