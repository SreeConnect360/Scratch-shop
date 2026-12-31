import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../core/errors/app_problem.dart';
import '../../core/utils/format.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/services.dart';
import '../../data/repositories/wallet.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/messages.dart';

/// Adds money to the wallet through the payment sheet.
class AddMoney extends ConsumerStatefulWidget {
  const AddMoney({super.key, this.missing = 0});

  /// What an order still needs; offered first.
  final double missing;

  @override
  ConsumerState<AddMoney> createState() => _AddMoneyState();
}

class _AddMoneyState extends ConsumerState<AddMoney> {
  static const List<int> _choices = [200, 500, 1000, 2000];
  static const int _shown = 4;

  late final int _needed = widget.missing.ceil();
  late final TextEditingController _amount = TextEditingController(text: _needed > 0 ? '$_needed' : '');
  bool _isBusy = false;
  String? _problem;

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  Future<void> _add() async {
    final amount = int.tryParse(_amount.text) ?? 0;
    if (amount < WalletDesk.smallest || amount > WalletDesk.largest) {
      return setState(() => _problem = 'Enter an amount from ₹1 to ${formatMoney(WalletDesk.largest)}.');
    }
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    String? problem;
    try {
      final profile = ref.read(customerProvider).profile;
      final desk = ref.read(walletDeskProvider);
      final proof = await ref.read(paymentProvider).collect(
            order: await desk.start(amount),
            description: 'Money for your ReeVibes wallet',
            name: profile.fullName,
            email: profile.email,
            phone: profile.phone,
          );
      if (proof != null) {
        await desk.confirm(proof);
        if (!mounted) return;
        _amount.clear();
        unawaited(HapticFeedback.mediumImpact());
        showMessage(null, '${formatMoney(amount)} is in your wallet.');
      }
    } on AppProblem catch (error) {
      problem = error.message;
    }
    if (!mounted) return;
    setState(() {
      _isBusy = false;
      _problem = problem;
    });
  }

  @override
  Widget build(BuildContext context) {
    final choices = {if (_needed > 0) _needed, ..._choices}.take(_shown);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Add money', style: context.texts.titleMedium),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          children: [
            for (final choice in choices)
              ActionChip(
                label: Text(formatMoney(choice)),
                shape: const StadiumBorder(),
                backgroundColor: context.brand.card,
                side: BorderSide(color: Gold.base.withValues(alpha: .5)),
                onPressed: _isBusy ? null : () => setState(() => _amount.text = '$choice'),
              ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: TextField(
                controller: _amount,
                enabled: !_isBusy,
                keyboardType: TextInputType.number,
                textInputAction: TextInputAction.done,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(5)],
                onSubmitted: (_) => _add(),
                decoration: InputDecoration(hintText: 'Amount', prefixText: '₹ ', isDense: true, errorText: _problem, errorMaxLines: 4),
              ),
            ),
            const SizedBox(width: 8),
            GoldButton(label: 'Add money', isBusy: _isBusy, onPressed: _add),
          ],
        ),
      ],
    );
  }
}

/// Moves the value of a gift card into the wallet.
class GiftCardForm extends ConsumerStatefulWidget {
  const GiftCardForm({super.key});

  @override
  ConsumerState<GiftCardForm> createState() => _GiftCardFormState();
}

class _GiftCardFormState extends ConsumerState<GiftCardForm> {
  final TextEditingController _code = TextEditingController();
  bool _isBusy = false;
  String? _problem;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _redeem() async {
    if (_code.text.trim().isEmpty) return setState(() => _problem = 'Enter the code of your gift card.');
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    String? problem;
    try {
      final amount = await ref.read(customerProvider.notifier).redeemGiftCard(_code.text);
      if (!mounted) return;
      _code.clear();
      FocusManager.instance.primaryFocus?.unfocus();
      showMessage(context, '${formatMoney(amount)} is in your wallet.');
    } on AppProblem catch (error) {
      problem = error.message;
    }
    if (!mounted) return;
    setState(() {
      _isBusy = false;
      _problem = problem;
    });
  }

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Add a gift card', style: context.texts.titleMedium),
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: TextField(
                  controller: _code,
                  enabled: !_isBusy,
                  autocorrect: false,
                  textCapitalization: TextCapitalization.characters,
                  onSubmitted: (_) => _redeem(),
                  decoration: InputDecoration(hintText: 'Gift card code', isDense: true, errorText: _problem, errorMaxLines: 3),
                ),
              ),
              const SizedBox(width: 8),
              LineButton(label: 'Add card', isBusy: _isBusy, onPressed: _redeem),
            ],
          ),
        ],
      );
}
