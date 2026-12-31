import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../app/theme/brand.dart';
import '../../core/utils/format.dart';

/// Two handles on one bar, and a box for each when typing is easier.
class PriceRange extends StatefulWidget {
  const PriceRange({super.key, required this.lowest, required this.highest, required this.min, required this.max, required this.onChanged});

  /// The cheapest and the dearest piece in the list.
  final double lowest;
  final double highest;
  final double? min;
  final double? max;

  /// Null at either end of the scale, so the filter counts only when it takes something away.
  final void Function(double? min, double? max) onChanged;

  @override
  State<PriceRange> createState() => _PriceRangeState();
}

class _PriceRangeState extends State<PriceRange> {
  static const double _step = 50;

  late RangeValues _range = RangeValues(widget.min ?? widget.lowest, widget.max ?? widget.highest);
  late final TextEditingController _from = TextEditingController(text: _text(_range.start));
  late final TextEditingController _to = TextEditingController(text: _text(_range.end));

  static String _text(double amount) => '${amount.round()}';

  @override
  void didUpdateWidget(PriceRange old) {
    super.didUpdateWidget(old);
    final now = RangeValues(widget.min ?? widget.lowest, widget.max ?? widget.highest);
    // The sheet was cleared.
    if (now != _range && (widget.min != old.min || widget.max != old.max)) _show(now);
  }

  @override
  void dispose() {
    _from.dispose();
    _to.dispose();
    super.dispose();
  }

  void _show(RangeValues range) {
    _range = range;
    if (_from.text != _text(range.start)) _from.text = _text(range.start);
    if (_to.text != _text(range.end)) _to.text = _text(range.end);
  }

  void _set(double from, double to) {
    final low = (from < to ? from : to).clamp(widget.lowest, widget.highest);
    final high = (from < to ? to : from).clamp(widget.lowest, widget.highest);
    setState(() => _show(RangeValues(low, high)));
    widget.onChanged(low <= widget.lowest ? null : low, high >= widget.highest ? null : high);
  }

  void _readBoxes() => _set(double.tryParse(_from.text) ?? widget.lowest, double.tryParse(_to.text) ?? widget.highest);

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Price', style: context.texts.titleSmall),
            SliderTheme(
              data: SliderTheme.of(context).copyWith(
                trackHeight: 3,
                activeTrackColor: Gold.base,
                inactiveTrackColor: context.brand.ink.withValues(alpha: .14),
                thumbColor: Gold.base,
                overlayColor: Gold.base.withValues(alpha: .15),
              ),
              child: RangeSlider(
                min: widget.lowest,
                max: widget.highest,
                values: _range,
                semanticFormatterCallback: formatMoney,
                onChanged: (range) {
                  double rounded(double amount) => amount <= widget.lowest || amount >= widget.highest ? amount : (amount / _step).round() * _step;
                  _set(rounded(range.start), rounded(range.end));
                },
              ),
            ),
            Row(
              children: [
                _box('From', _from),
                const SizedBox(width: 12),
                _box('To', _to),
              ],
            ),
            const SizedBox(height: 6),
            Text('Pieces here cost ${formatMoney(widget.lowest)} to ${formatMoney(widget.highest)}.', style: context.texts.bodySmall),
          ],
        ),
      );

  Widget _box(String label, TextEditingController text) => Expanded(
        child: Focus(
          onFocusChange: (hasFocus) => hasFocus ? null : _readBoxes(),
          child: TextField(
            controller: text,
            keyboardType: TextInputType.number,
            textInputAction: TextInputAction.done,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
            onSubmitted: (_) => _readBoxes(),
            decoration: InputDecoration(labelText: label, prefixText: '₹ ', isDense: true),
          ),
        ),
      );
}
