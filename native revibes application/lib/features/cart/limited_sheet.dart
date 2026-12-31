import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';
import '../../data/rules/bag_rules.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/photo.dart';

/// Less is in stock than was wanted. Answers true to go on with what is left.
Future<bool> askAboutLimited(BuildContext context, List<StockCut> cuts, {required bool isAnythingLeft}) async =>
    await showFormSheet<bool>(context, _LimitedSheet(cuts, isAnythingLeft)) ?? false;

class _LimitedSheet extends StatelessWidget {
  const _LimitedSheet(this.cuts, this.isAnythingLeft);

  final List<StockCut> cuts;
  final bool isAnythingLeft;

  @override
  Widget build(BuildContext context) => FormSheet(
        title: 'Some pieces are limited',
        text: isAnythingLeft ? 'You can carry on with what is available, or go back and change your bag.' : 'None of these pieces can be ordered right now.',
        children: [
          for (final cut in cuts)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                children: [
                  ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 48, height: 60, child: Photo(cut.line.image))),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(cut.line.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.titleSmall),
                        Text(cut.reason, style: context.texts.bodySmall?.copyWith(color: context.brand.danger)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 6),
          if (isAnythingLeft) ...[GoldButton(label: 'Order what is available', isWide: true, onPressed: () => Navigator.pop(context, true)), const SizedBox(height: 8)],
          LineButton(label: 'Back to my bag', isWide: true, onPressed: () => Navigator.pop(context, false)),
        ],
      );
}
