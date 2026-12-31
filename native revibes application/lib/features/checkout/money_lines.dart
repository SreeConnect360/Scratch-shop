import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';

/// What a line of an account says: a name on the left and an amount or a word on the right.
class MoneyLine extends StatelessWidget {
  const MoneyLine(this.label, this.value, {super.key, this.isGood = false, this.isTotal = false});

  final String label;
  final String value;
  final bool isGood;
  final bool isTotal;

  @override
  Widget build(BuildContext context) {
    final style = isTotal ? context.texts.titleMedium : context.texts.bodyMedium;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Flexible(child: Text(label, style: isTotal ? style : style?.copyWith(color: context.brand.muted))),
          const SizedBox(width: 12),
          Flexible(child: Text(value, textAlign: TextAlign.end, style: style?.copyWith(color: isGood ? context.brand.success : (isTotal ? context.brand.accent : null)))),
        ],
      ),
    );
  }
}
