import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';
import '../../core/utils/format.dart';
import '../../shared/animations/press_scale.dart';
import '../../shared/widgets/form_sheet.dart';
import '../account/wallet_forms.dart';

/// One way for the whole order; an order is never split between two.
enum PayWay {
  online('Pay online', Icons.credit_card_rounded),
  wallet('ReeVibes wallet', Icons.account_balance_wallet_outlined),
  cash('Cash on delivery', Icons.local_shipping_outlined);

  const PayWay(this.label, this.icon);
  final String label;
  final IconData icon;
}

class PayChoice extends StatelessWidget {
  const PayChoice({super.key, required this.chosen, required this.total, required this.balance, required this.allowsCash, required this.onChosen});

  final PayWay chosen;
  final double total;
  final double balance;

  /// Every piece in the order allows cash on delivery.
  final bool allowsCash;
  final ValueChanged<PayWay> onChosen;

  String _textOf(PayWay way) => switch (way) {
        PayWay.online => 'UPI, cards and net banking',
        PayWay.wallet => '${formatMoney(balance)} available',
        PayWay.cash => 'Pay ${formatMoney(total)} when it arrives',
      };

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final way in PayWay.values)
            if (way != PayWay.cash || allowsCash)
              Padding(padding: const EdgeInsets.only(bottom: 10), child: _Way(way: way, isChosen: way == chosen, text: _textOf(way), onTap: () => onChosen(way))),
          AnimatedSize(
            duration: context.isStill ? Duration.zero : Motion.base,
            alignment: Alignment.topCenter,
            child: chosen == PayWay.wallet ? _Wallet(total: total, balance: balance) : const SizedBox(width: double.infinity),
          ),
        ],
      );
}

/// What the wallet holds against what the order costs, and how to fill it.
class _Wallet extends StatelessWidget {
  const _Wallet({required this.total, required this.balance});

  final double total;
  final double balance;

  @override
  Widget build(BuildContext context) {
    final missing = total > balance ? total - balance : 0.0;
    return InfoCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(
            liveRegion: true,
            child: missing > 0
                ? Text.rich(TextSpan(
                    text: 'This order costs ${formatMoney(total)} and your wallet holds ${formatMoney(balance)}. ',
                    children: [TextSpan(text: 'Add ${formatMoney(missing)} to continue', style: const TextStyle(fontWeight: FontWeight.w700)), const TextSpan(text: ', or choose Pay online.')],
                  ))
                : Text('After this order ${formatMoney(balance - total)} stays in your wallet.'),
          ),
          const SizedBox(height: 18),
          AddMoney(key: ValueKey(missing > 0), missing: missing),
          const SizedBox(height: 20),
          const GiftCardForm(),
        ],
      ),
    );
  }
}

class _Way extends StatelessWidget {
  const _Way({required this.way, required this.isChosen, required this.text, required this.onTap});

  final PayWay way;
  final bool isChosen;
  final String text;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        selected: isChosen,
        child: PressScale(
          onTap: onTap,
          label: '${way.label}. $text',
          scale: .98,
          child: AnimatedContainer(
            duration: Motion.fast,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              color: isChosen ? Gold.base.withValues(alpha: .1) : context.brand.card,
              border: Border.all(width: 1.5, color: isChosen ? Gold.base : context.brand.border),
            ),
            child: Row(
              children: [
                Icon(way.icon, color: context.brand.accent),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [Text(way.label, style: context.texts.titleSmall), const SizedBox(height: 2), Text(text, style: context.texts.bodySmall)],
                  ),
                ),
                const SizedBox(width: 8),
                Icon(isChosen ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded, size: 20, color: isChosen ? Gold.base : context.brand.muted),
              ],
            ),
          ),
        ),
      );
}
