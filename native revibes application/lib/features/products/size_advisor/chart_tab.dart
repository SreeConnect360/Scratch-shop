import 'package:flutter/material.dart';

import '../../../app/theme/brand.dart';
import '../../../data/rules/size_chart.dart';
import 'figures.dart';
import 'parts.dart';

/// The size chart in cm or inches, and how to measure.
class ChartTab extends StatefulWidget {
  const ChartTab({super.key, required this.chart, required this.wear, this.yourSize});

  final List<SizeRow> chart;
  final Wear wear;

  /// The shopper's own size, once it is known.
  final String? yourSize;

  @override
  State<ChartTab> createState() => _ChartTabState();
}

class _ChartTabState extends State<ChartTab> {
  bool _inInches = false;

  @override
  Widget build(BuildContext context) {
    final brand = context.brand;
    final areas = widget.wear.areas;
    Widget cell(String text, {bool isBold = false, String? note}) => Padding(
          padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 12),
          child: Column(
            children: [
              Text(text, textAlign: TextAlign.center, style: context.texts.bodyMedium?.copyWith(fontWeight: isBold ? FontWeight.w700 : null)),
              if (note != null) Text(note, style: context.texts.labelSmall?.copyWith(color: brand.accent)),
            ],
          ),
        );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(child: Text(widget.wear.chartTitle, style: context.texts.headlineSmall)),
            UnitSwitch(units: ('cm', 'in'), isSecond: _inInches, onChanged: (inInches) => setState(() => _inInches = inInches)),
          ],
        ),
        const SizedBox(height: 16),
        ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: DecoratedBox(
            decoration: BoxDecoration(border: Border.all(color: brand.border), borderRadius: BorderRadius.circular(16)),
            child: Table(
              defaultVerticalAlignment: TableCellVerticalAlignment.middle,
              border: TableBorder(horizontalInside: BorderSide(color: brand.border)),
              children: [
                TableRow(
                  decoration: BoxDecoration(color: brand.surface),
                  children: [for (final name in ['Size', ...areas.map((area) => area.label)]) Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Text(name, textAlign: TextAlign.center, style: context.texts.labelMedium?.copyWith(color: brand.muted)))],
                ),
                for (final row in widget.chart)
                  TableRow(
                    decoration: BoxDecoration(color: row.size == widget.yourSize ? Gold.base.withValues(alpha: .16) : null),
                    children: [
                      cell(row.size, isBold: true, note: row.size == widget.yourSize ? 'Yours' : null),
                      for (final area in areas) cell(row.ranges[area] == null ? '–' : formatRange(row.ranges[area]!, inInches: _inInches), isBold: row.size == widget.yourSize),
                    ],
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 20),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(border: Border.all(color: brand.border), borderRadius: BorderRadius.circular(16)),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(width: 100, child: MeasureDiagram(widget.wear)),
              const SizedBox(width: 18),
              Expanded(
                child: Column(
                  children: [
                    for (final (index, area) in areas.indexed)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              width: 22,
                              height: 22,
                              alignment: Alignment.center,
                              decoration: const BoxDecoration(shape: BoxShape.circle, color: Gold.base),
                              child: Text('${index + 1}', style: context.texts.labelSmall?.copyWith(color: Gold.ink, height: 1)),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text.rich(TextSpan(
                                text: '${area.label}. ',
                                style: context.texts.titleSmall,
                                children: [TextSpan(text: area.howTo, style: context.texts.bodyMedium?.copyWith(color: brand.muted))],
                              )),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Text('A general guide for each size. Pieces can differ a little from one another.', style: context.texts.bodySmall),
      ],
    );
  }
}
