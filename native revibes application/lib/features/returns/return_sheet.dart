import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../core/errors/app_problem.dart';
import '../../core/utils/format.dart';
import '../../data/models/bag_line.dart';
import '../../data/models/order.dart';
import '../../data/repositories/orders.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/fields.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/photo_picker.dart';

Future<void> showReturn(BuildContext context, {required Order order, required BagLine line, required int units}) => showFormSheet<void>(context, _ReturnSheet(order: order, line: line, units: units));

class _ReturnSheet extends ConsumerStatefulWidget {
  const _ReturnSheet({required this.order, required this.line, required this.units});

  final Order order;
  final BagLine line;

  /// Pieces that can still be sent back.
  final int units;

  @override
  ConsumerState<_ReturnSheet> createState() => _ReturnSheetState();
}

class _ReturnSheetState extends ConsumerState<_ReturnSheet> {
  static const String _fit = "It doesn't fit";
  static const String _mind = 'I changed my mind';
  static const List<String> _reasons = [
    _fit, 'I received the wrong piece', 'It is faulty or poorly made', 'It arrived damaged', 'It looks different from the photos', 'Something is missing', _mind, //
  ];
  static const int _longest = 500;

  final TextEditingController _comment = TextEditingController();
  String _reason = '';
  int _qty = 1;
  List<PickedPhoto> _photos = const [];
  bool _isBusy = false;
  String? _problem;

  /// Photos help when something is wrong with the piece.
  bool get _wantsPhotos => _reason.isNotEmpty && _reason != _fit && _reason != _mind;
  bool get _isToWallet => widget.order.razorpayAmountPaid <= 0;

  String get _wayBack {
    final Order(:walletAmountUsed, :razorpayAmountPaid) = widget.order;
    if (razorpayAmountPaid > 0 && walletAmountUsed > 0) return 'back to your wallet and the account you paid with, in the same shares';
    if (razorpayAmountPaid > 0) return 'to the account you paid with, usually 5 to 7 working days after we receive the piece';
    return 'to your ReeVibes wallet once we receive the piece';
  }

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _ask() async {
    if (_reason.isEmpty) return setState(() => _problem = 'Choose why you are returning it.');
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    try {
      await ref.read(ordersProvider.notifier).askForReturn(
            order: widget.order,
            line: widget.line,
            qty: _qty,
            reason: _reason,
            comment: _comment.text.trim(),
            photos: [if (_wantsPhotos) for (final photo in _photos) photo.forServer],
            toWallet: _isToWallet,
          );
      if (mounted) Navigator.pop(context);
      showMessage(null, 'Return requested. We will tell you when it is approved.');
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
        title: 'Return this piece',
        text: '${widget.line.name}, size ${sizesOf(widget.line)}',
        image: widget.line.image,
        children: [
          ChoiceBox(label: 'Why are you returning it?', value: _reason, options: _reasons, onChanged: (reason) => setState(() => _reason = reason)),
          if (widget.units > 1)
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: Row(children: [Expanded(child: Text('How many?', style: context.texts.titleSmall)), QuantityStepper(value: _qty, max: widget.units, onChanged: (qty) => setState(() => _qty = qty))]),
            ),
          if (_wantsPhotos) ...[
            const FieldLabel('Photos of the problem', isOptional: true),
            PhotoPicker(photos: _photos, onChanged: (photos) => setState(() => _photos = photos)),
            const SizedBox(height: 16),
          ],
          TextBox(label: 'Anything else?', isOptional: true, controller: _comment, maxLength: _longest, maxLines: 3, capitalization: TextCapitalization.sentences),
          InfoCard(
            child: Text('${formatMoney(widget.order.refundFor(widget.line, _qty))} goes $_wayBack.', style: context.texts.bodyMedium),
          ),
          const SizedBox(height: 16),
          FormProblem(_problem),
          GoldButton(label: 'Ask for a return', isBusy: _isBusy, isWide: true, onPressed: _ask),
        ],
      );
}
