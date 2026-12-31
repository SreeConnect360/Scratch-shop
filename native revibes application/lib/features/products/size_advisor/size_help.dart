import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../app/theme/brand.dart';
import '../../../data/models/product.dart';
import '../../../data/repositories/preferences.dart';
import '../../../data/rules/size_chart.dart';
import '../../../data/rules/size_fit.dart';
import 'advisor_sheet.dart';

/// Opens the size advisor and the size chart. Shows nothing for pieces whose sizes have no measurements.
class SizeHelp extends ConsumerWidget {
  const SizeHelp({super.key, required this.product, required this.onAnswer});

  final Product product;
  final ValueChanged<AdvisorAnswer> onAnswer;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final chart = sizeChartOf(product);
    if (chart.isEmpty) return const SizedBox.shrink();
    final body = ref.watch(bodyProvider);
    // Someone who measured themselves may be buying this one for somebody else.
    final isForThem = body != null && (product.gender == 'Unisex' || product.gender.isEmpty || departmentOf(product) == body.department);
    final known = isForThem ? body : null;
    final best = known == null ? null : adviseSize(chart, wearOf(product), known)?.best;
    Future<void> open({required bool opensChart}) async {
      final answer = await showSizeAdvisor(context, product: product, known: known, opensChart: opensChart, onMeasured: ref.read(bodyProvider.notifier).set);
      if (answer != null) onAnswer(answer);
    }

    final edge = BorderSide(color: Gold.base.withValues(alpha: .4));
    return Material(
      color: Gold.base.withValues(alpha: .1),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: edge),
      clipBehavior: Clip.antiAlias,
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: InkWell(
                onTap: () => open(opensChart: false),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                  child: Row(
                    children: [
                      Icon(Icons.straighten_rounded, size: 20, color: context.brand.accent),
                      const SizedBox(width: 10),
                      Expanded(
                        child: best == null
                            ? Text('Find my size', style: context.texts.titleSmall)
                            : Text.rich(TextSpan(
                                text: 'Your size is ',
                                children: [
                                  TextSpan(text: best.size, style: const TextStyle(fontWeight: FontWeight.w700)),
                                  TextSpan(text: ' (${best.match}% match)', style: TextStyle(color: context.brand.muted)),
                                ],
                              )),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            InkWell(
              onTap: () => open(opensChart: true),
              child: DecoratedBox(
                decoration: BoxDecoration(border: Border(left: edge)),
                child: Padding(padding: const EdgeInsets.symmetric(horizontal: 14), child: Center(child: Text('Size chart', style: context.texts.titleSmall))),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
