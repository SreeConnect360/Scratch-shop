import 'dart:async';

import 'package:razorpay_flutter/razorpay_flutter.dart';

import 'shop_bridge.dart';

/// Razorpay's native payment screen, which can open UPI apps directly.
class Payment {
  Completer<Map<String, String>?>? _current;

  /// Answers what the server needs to check the payment, or null when the customer closed the screen.
  Future<Map<String, String>?> collect(Object? options) async {
    if (options is! Map) throw const ShopProblem('The payment could not start. Please try again.');
    if (_current != null) throw const ShopProblem('A payment is already open.');
    final result = _current = Completer<Map<String, String>?>();
    final razorpay = Razorpay()
      ..on(Razorpay.EVENT_PAYMENT_SUCCESS, (PaymentSuccessResponse paid) {
        _finish(result, () => result.complete({
              'razorpay_payment_id': paid.paymentId ?? '',
              'razorpay_order_id': paid.orderId ?? '',
              'razorpay_signature': paid.signature ?? '',
            }));
      })
      ..on(Razorpay.EVENT_PAYMENT_ERROR, (PaymentFailureResponse failure) {
        _finish(result, () {
          if (failure.code == Razorpay.PAYMENT_CANCELLED) return result.complete(null);
          result.completeError(const ShopProblem('The payment did not go through. If money left your account, your bank returns it.'));
        });
      });
    try {
      razorpay.open(Map<String, dynamic>.from(options));
      return await result.future;
    } finally {
      _current = null;
      razorpay.clear();
    }
  }

  void _finish(Completer<Map<String, String>?> result, void Function() complete) {
    if (!result.isCompleted) complete();
  }
}
