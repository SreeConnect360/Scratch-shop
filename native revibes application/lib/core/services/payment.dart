import 'dart:async';

import 'package:razorpay_flutter/razorpay_flutter.dart';

import '../../data/repositories/orders.dart';
import '../config/app_config.dart';
import '../errors/app_problem.dart';

/// Razorpay's native payment sheet, which can open UPI apps directly.
class Payment {
  static const String _gold = '#D4AF37';
  bool _isOpen = false;

  /// Answers what the server needs to check the payment, or null when the customer closed the sheet.
  Future<PaymentProof?> collect({
    required ({String id, int amount, String currency}) order,
    required String description,
    required String name,
    required String email,
    required String phone,
  }) async {
    if (_isOpen) throw const AppProblem('A payment is already open.');
    _isOpen = true;
    final result = Completer<PaymentProof?>();
    void finish(void Function() complete) {
      if (!result.isCompleted) complete();
    }

    final razorpay = Razorpay()
      ..on(Razorpay.EVENT_PAYMENT_SUCCESS, (PaymentSuccessResponse paid) {
        finish(() => result.complete(PaymentProof(paymentId: paid.paymentId ?? '', orderId: paid.orderId ?? order.id, signature: paid.signature ?? '')));
      })
      ..on(Razorpay.EVENT_PAYMENT_ERROR, (PaymentFailureResponse failure) {
        finish(() {
          if (failure.code == Razorpay.PAYMENT_CANCELLED) return result.complete(null);
          result.completeError(const AppProblem('The payment did not go through. If money left your account, your bank returns it.'));
        });
      });
    try {
      razorpay.open({
        'key': AppConfig.razorpayKeyId,
        'amount': order.amount,
        'currency': order.currency,
        'name': 'ReeVibes',
        'description': description,
        'image': '${AppConfig.siteUrl}/favicon.png',
        'order_id': order.id,
        'prefill': {'name': name, 'email': email, 'contact': phone},
        'theme': {'color': _gold},
      });
      return await result.future;
    } finally {
      _isOpen = false;
      razorpay.clear();
    }
  }
}
