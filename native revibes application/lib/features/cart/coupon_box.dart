import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../app/theme/brand.dart';
import '../../data/models/coupon.dart';
import '../../shared/widgets/buttons.dart';

/// A coupon for the whole order.
class CouponBox extends StatefulWidget {
  const CouponBox({super.key, required this.coupon, required this.onApply, required this.onRemove});

  final Coupon? coupon;

  /// Answers why the code can't be used, or null when it is applied.
  final String? Function(String code) onApply;
  final VoidCallback onRemove;

  @override
  State<CouponBox> createState() => _CouponBoxState();
}

class _CouponBoxState extends State<CouponBox> {
  final TextEditingController _code = TextEditingController();
  String? _problem;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  void _apply() {
    if (_code.text.trim().isEmpty) return setState(() => _problem = 'Enter a coupon code.');
    final problem = widget.onApply(_code.text);
    if (problem == null) {
      _code.clear();
      FocusManager.instance.primaryFocus?.unfocus();
      HapticFeedback.lightImpact();
    }
    setState(() => _problem = problem);
  }

  @override
  Widget build(BuildContext context) {
    final coupon = widget.coupon;
    if (coupon != null) {
      return Container(
        padding: const EdgeInsets.fromLTRB(14, 4, 4, 4),
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), color: context.brand.success.withValues(alpha: .08), border: Border.all(color: context.brand.success.withValues(alpha: .35))),
        child: Row(
          children: [
            Icon(Icons.local_offer_outlined, size: 18, color: context.brand.success),
            const SizedBox(width: 10),
            Expanded(child: Text('${coupon.code}: ${coupon.offer}', style: context.texts.titleSmall)),
            RoundButton(icon: Icons.close_rounded, label: 'Remove coupon', iconSize: 18, onPressed: widget.onRemove),
          ],
        ),
      );
    }
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: TextField(
            controller: _code,
            textCapitalization: TextCapitalization.characters,
            textInputAction: TextInputAction.done,
            autocorrect: false,
            onSubmitted: (_) => _apply(),
            decoration: InputDecoration(hintText: 'Coupon code', isDense: true, errorText: _problem, errorMaxLines: 3),
          ),
        ),
        const SizedBox(width: 8),
        LineButton(label: 'Apply', onPressed: _apply),
      ],
    );
  }
}
