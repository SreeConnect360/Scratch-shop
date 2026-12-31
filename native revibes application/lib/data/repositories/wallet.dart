import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/app_problem.dart';
import '../../core/utils/json.dart';
import 'customer.dart';
import 'orders.dart' show PaymentProof;
import 'providers.dart';

final Provider<WalletDesk> walletDeskProvider = Provider(WalletDesk.new);

/// Money for the wallet. The balance changes only when the server has checked the payment.
class WalletDesk {
  WalletDesk(this._ref);

  static const int smallest = 1;
  static const int largest = 50000;
  static const int _attempts = 3;
  static const Duration _pause = Duration(milliseconds: 1500);

  final Ref _ref;

  Future<({String id, int amount, String currency})> start(int rupees) async {
    final reply = Read.map(await _ref.read(apiProvider).post('/api/wallet/topup', {'amount': rupees}));
    final id = Read.text(reply['orderId']);
    if (id.isEmpty) throw const AppProblem('The payment could not start. Nothing was charged. Please try again.');
    return (id: id, amount: Read.whole(reply['amount']), currency: Read.text(reply['currency'], 'INR'));
  }

  Future<void> confirm(PaymentProof proof) async {
    for (var attempt = 1; ; attempt++) {
      try {
        final reply = Read.map(await _ref.read(apiProvider).post('/api/wallet/topup/confirm', {
          'razorpay_order_id': proof.orderId,
          'razorpay_payment_id': proof.paymentId,
          'razorpay_signature': proof.signature,
        }));
        _ref.read(customerProvider.notifier).showWallet(Read.number(reply['walletBalance']));
        return;
      } on AppProblem catch (problem) {
        debugPrint('Confirming a wallet payment, attempt $attempt: ${problem.message}');
        // Razorpay also tells the server itself, so the money is not lost.
        if (attempt == _attempts) throw AppProblem('Your payment went through and is added to your wallet within a few minutes. Payment ID: ${proof.paymentId}');
        await Future<void>.delayed(_pause * attempt);
      }
    }
  }
}
