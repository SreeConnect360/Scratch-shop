import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/app_problem.dart';
import '../../core/utils/format.dart';
import '../../data/models/order.dart';
import '../../data/repositories/orders.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/fields.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';

Future<void> showCancel(BuildContext context, Order order) => showFormSheet<void>(context, _CancelSheet(order));

class _CancelSheet extends ConsumerStatefulWidget {
  const _CancelSheet(this.order);

  final Order order;

  @override
  ConsumerState<_CancelSheet> createState() => _CancelSheetState();
}

class _CancelSheetState extends ConsumerState<_CancelSheet> {
  static const String _other = 'Other';
  static const List<String> _reasons = ['I ordered by mistake', 'I changed my mind', 'I found something else', 'I will buy it later', _other];
  static const int _longest = 300;

  final TextEditingController _note = TextEditingController();
  String _reason = '';
  bool _isBusy = false;
  String? _problem;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _cancel() async {
    final note = _note.text.trim();
    if (_reason.isEmpty) return setState(() => _problem = 'Choose why you are cancelling.');
    if (_reason == _other && note.isEmpty) return setState(() => _problem = 'Tell us what happened.');
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    try {
      await ref.read(ordersProvider.notifier).cancel(widget.order.id, reason: _reason, note: note);
      if (mounted) Navigator.pop(context);
      showMessage(null, 'Your order is cancelled.');
    } on AppProblem catch (error) {
      if (!mounted) return;
      setState(() {
        _isBusy = false;
        _problem = error.message;
      });
    }
  }

  @override
  Widget build(BuildContext context) => FormSheet(
        title: 'Cancel this order?',
        text: [
          if (widget.order.walletAmountUsed > 0) 'Your money comes back to your wallet at once.',
          if (widget.order.razorpayAmountPaid > 0) 'We send ${formatMoney(widget.order.razorpayAmountPaid)} back to ${widget.order.paymentDetail == null ? 'the account you paid with' : 'your ${widget.order.paymentDetail}'}, usually within 3 days.',
        ].join(' '),
        children: [
          ChoiceBox(label: 'Why are you cancelling?', value: _reason, options: _reasons, onChanged: (reason) => setState(() => _reason = reason)),
          TextBox(label: _reason == _other ? 'What happened?' : 'Anything else?', isOptional: _reason != _other, controller: _note, maxLength: _longest, maxLines: 3, capitalization: TextCapitalization.sentences),
          FormProblem(_problem),
          LineButton(label: 'Cancel order', isBusy: _isBusy, isWide: true, onPressed: _cancel),
          const SizedBox(height: 8),
          GoldButton(label: 'Keep my order', isWide: true, onPressed: _isBusy ? null : () => Navigator.pop(context)),
        ],
      );
}
