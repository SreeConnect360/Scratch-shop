import 'package:flutter/material.dart';

import '../../../app/theme/brand.dart';
import '../../../app/window.dart';
import '../../../data/models/product.dart';
import '../../../data/rules/size_chart.dart';
import '../../../data/rules/size_fit.dart';
import '../../../shared/widgets/buttons.dart';
import '../../../shared/widgets/photo.dart';
import 'chart_tab.dart';
import 'result_step.dart';
import 'steps.dart';

/// What the shopper decided in the advisor.
typedef AdvisorAnswer = ({String size, bool addsToBag});

/// Opens the size advisor or the size chart. Answers the chosen size, or null when it was only read.
Future<AdvisorAnswer?> showSizeAdvisor(BuildContext context, {required Product product, required Body? known, required ValueChanged<Body> onMeasured, bool opensChart = false}) =>
    showModalBottomSheet<AdvisorAnswer>(
      context: context,
      anchorPoint: handSide,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => FractionallySizedBox(heightFactor: .96, child: AdvisorSheet(product: product, known: known, onMeasured: onMeasured, opensChart: opensChart)),
    );

class AdvisorSheet extends StatefulWidget {
  const AdvisorSheet({super.key, required this.product, required this.known, required this.onMeasured, required this.opensChart});

  final Product product;
  final Body? known;
  final ValueChanged<Body> onMeasured;
  final bool opensChart;

  @override
  State<AdvisorSheet> createState() => _AdvisorSheetState();
}

class _AdvisorSheetState extends State<AdvisorSheet> {
  static const int _questions = 3;

  late final List<SizeRow> _chart = sizeChartOf(widget.product);
  late final Wear _wear = wearOf(widget.product);
  final ScrollController _scroll = ScrollController();
  late bool _isChart = widget.opensChart;
  late int _step = widget.known == null ? 0 : _questions;
  late Body _body = widget.known ?? Body.average[departmentOf(widget.product)]!;
  Units _units = (isFeet: false, isPounds: false);
  String? _viewed;

  bool get _isResult => _step == _questions;
  bool _isSoldOut(String size) => widget.product.unitsOf(size) == 0;

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _change(Body body) => setState(() {
        _body = body;
        _viewed = null;
      });

  void _goTo(int step) {
    if (step == _questions) widget.onMeasured(_body);
    setState(() => _step = step);
    if (_scroll.hasClients) _scroll.jumpTo(0);
  }

  @override
  Widget build(BuildContext context) {
    final advice = adviseSize(_chart, _wear, _body)!;
    final size = _viewed ?? advice.best.size;
    // Back goes one question back before it closes the advisor.
    return PopScope(
      canPop: _isChart || _isResult || _step == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _goTo(_step - 1);
      },
      child: Column(
        children: [
          _Header(product: widget.product, isChart: _isChart, onTab: (isChart) => setState(() => _isChart = isChart)),
          Expanded(
            child: SingleChildScrollView(
              controller: _scroll,
              padding: const EdgeInsets.all(20),
              child: Column(
                children: [
                  if (!_isChart && !_isResult) _Progress(step: _step, of: _questions),
                  AnimatedSwitcher(
                    duration: context.isStill ? Duration.zero : Motion.base,
                    layoutBuilder: (current, previous) => Stack(alignment: Alignment.topCenter, children: [...previous, ?current]),
                    child: KeyedSubtree(
                      key: ValueKey(_isChart ? 'chart' : _step),
                      child: _isChart
                          ? ChartTab(chart: _chart, wear: _wear, yourSize: _isResult || widget.known != null ? advice.best.size : null)
                          : switch (_step) {
                              0 => MeasureStep(body: _body, wear: _wear, units: _units, estimate: advice.best.size, onChanged: _change, onUnits: (units) => setState(() => _units = units)),
                              1 => ShapeStep(body: _body, wear: _wear, onChanged: _change),
                              2 => PreferenceStep(value: _body.preference, wear: _wear, onChanged: (preference) => _change(_body.copyWith(preference: preference))),
                              _ => ResultStep(advice: advice, viewed: size, isSoldOut: _isSoldOut, onView: (size) => setState(() => _viewed = size)),
                            },
                    ),
                  ),
                ],
              ),
            ),
          ),
          if (!_isChart)
            DecoratedBox(
              decoration: BoxDecoration(border: Border(top: BorderSide(color: context.brand.border))),
              child: SafeArea(top: false, minimum: const EdgeInsets.only(bottom: 12), child: Padding(padding: const EdgeInsets.fromLTRB(20, 14, 20, 0), child: _isResult ? _choices(size) : _next())),
            ),
        ],
      ),
    );
  }

  Widget _next() => Row(
        children: [
          if (_step > 0) ...[RoundButton(icon: Icons.arrow_back_rounded, label: 'Back', background: context.brand.surface2, onPressed: () => _goTo(_step - 1)), const SizedBox(width: 12)],
          Expanded(child: GoldButton(label: _step == _questions - 1 ? 'See my size' : 'Continue', isWide: true, onPressed: () => _goTo(_step + 1))),
        ],
      );

  Widget _choices(String size) {
    final isSoldOut = _isSoldOut(size);
    void answer({required bool addsToBag}) => Navigator.pop(context, (size: size, addsToBag: addsToBag));
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        GoldButton(label: isSoldOut ? '$size is sold out' : 'Add $size to bag', isWide: true, onPressed: isSoldOut ? null : () => answer(addsToBag: true)),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            TextLink(label: 'Only select $size', color: context.brand.muted, onPressed: isSoldOut ? null : () => answer(addsToBag: false)),
            const SizedBox(width: 12),
            TextLink(label: 'Change my details', color: context.brand.muted, onPressed: () => _goTo(0)),
          ],
        ),
      ],
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.product, required this.isChart, required this.onTab});

  final Product product;
  final bool isChart;
  final ValueChanged<bool> onTab;

  @override
  Widget build(BuildContext context) => DecoratedBox(
        decoration: BoxDecoration(border: Border(bottom: BorderSide(color: context.brand.border))),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Column(
            children: [
              Row(
                children: [
                  ClipRRect(borderRadius: BorderRadius.circular(8), child: SizedBox(width: 38, height: 48, child: Photo(product.image))),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('SIZE ADVISOR', style: context.texts.labelLarge?.copyWith(letterSpacing: 1.2)),
                        Text(product.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.bodySmall),
                      ],
                    ),
                  ),
                  RoundButton(icon: Icons.close_rounded, label: 'Close', onPressed: () => Navigator.pop(context)),
                ],
              ),
              Row(
                children: [
                  for (final (isThis, label) in const [(false, 'Find my size'), (true, 'Size chart')])
                    Semantics(
                      selected: isThis == isChart,
                      button: true,
                      child: InkWell(
                        onTap: () => onTab(isThis),
                        child: AnimatedContainer(
                          duration: Motion.base,
                          margin: const EdgeInsets.only(right: 24),
                          padding: const EdgeInsets.symmetric(vertical: 13),
                          decoration: BoxDecoration(border: Border(bottom: BorderSide(width: 2, color: isThis == isChart ? Gold.base : Colors.transparent))),
                          child: Text(label, style: context.texts.bodyMedium?.copyWith(fontWeight: isThis == isChart ? FontWeight.w700 : null, color: isThis == isChart ? null : context.brand.muted)),
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
      );
}

class _Progress extends StatelessWidget {
  const _Progress({required this.step, required this.of});

  final int step;
  final int of;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                for (var index = 0; index < of; index++)
                  Expanded(
                    child: Padding(
                      padding: EdgeInsets.only(right: index == of - 1 ? 0 : 6),
                      child: TweenAnimationBuilder<double>(
                        tween: Tween(end: index <= step ? 1 : 0),
                        duration: Motion.slow,
                        curve: Motion.enter,
                        builder: (_, value, _) => LinearProgressIndicator(value: value, minHeight: 4, borderRadius: BorderRadius.circular(4)),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            Text('Step ${step + 1} of $of', style: context.texts.bodySmall),
          ],
        ),
      );
}
