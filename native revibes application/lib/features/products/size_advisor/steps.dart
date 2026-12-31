import 'package:flutter/material.dart';

import '../../../app/theme/brand.dart';
import '../../../data/rules/size_chart.dart';
import '../../../data/rules/size_fit.dart';
import '../../../shared/widgets/buttons.dart';
import 'figures.dart';
import 'parts.dart';

typedef Units = ({bool isFeet, bool isPounds});

/// Step 1: height and weight beside a figure that grows with them.
class MeasureStep extends StatelessWidget {
  const MeasureStep({super.key, required this.body, required this.wear, required this.units, required this.estimate, required this.onChanged, required this.onUnits});

  final Body body;
  final Wear wear;
  final Units units;
  final String estimate;
  final ValueChanged<Body> onChanged;
  final ValueChanged<Units> onUnits;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const StepTitle("Let's find your fit", 'Your height and weight are all we need. Drag to adjust.'),
          const SizedBox(height: 16),
          _Departments(chosen: body.department, onChosen: (department) => onChanged(Body.average[department]!)),
          const SizedBox(height: 16),
          SizedBox(
            height: 264,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  width: 96,
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(color: context.brand.surface, borderRadius: BorderRadius.circular(16), border: Border.all(color: context.brand.border)),
                  child: BodyFigure(body: body, wear: wear),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      _Measure(
                        label: 'Height',
                        value: body.height,
                        shown: units.isFeet ? toFeet(body.height) : '${body.height}',
                        unit: units.isFeet ? '' : 'cm',
                        limits: Body.heights,
                        onChanged: (height) => onChanged(body.copyWith(height: height)),
                        units: UnitSwitch(units: ('cm', 'ft'), isSecond: units.isFeet, onChanged: (isFeet) => onUnits((isFeet: isFeet, isPounds: units.isPounds))),
                      ),
                      _Measure(
                        label: 'Weight',
                        value: body.weight,
                        shown: '${units.isPounds ? toPounds(body.weight) : body.weight}',
                        unit: units.isPounds ? 'lbs' : 'kg',
                        limits: Body.weights,
                        onChanged: (weight) => onChanged(body.copyWith(weight: weight)),
                        units: UnitSwitch(units: ('kg', 'lbs'), isSecond: units.isPounds, onChanged: (isPounds) => onUnits((isFeet: units.isFeet, isPounds: isPounds))),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            decoration: BoxDecoration(color: Gold.base.withValues(alpha: .1), borderRadius: BorderRadius.circular(16), border: Border.all(color: Gold.base.withValues(alpha: .4))),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [const GoldLabel('First guess'), const SizedBox(height: 2), Text('Gets better in the next two steps', style: context.texts.bodySmall)],
                  ),
                ),
                Semantics(
                  liveRegion: true,
                  label: 'Size $estimate',
                  excludeSemantics: true,
                  child: AnimatedSwitcher(
                    duration: Motion.base,
                    transitionBuilder: (child, shown) => ScaleTransition(scale: shown, child: child),
                    child: Text(estimate, key: ValueKey(estimate), style: context.texts.headlineMedium),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Icon(Icons.lock_outline_rounded, size: 15, color: context.brand.muted),
              const SizedBox(width: 8),
              Expanded(child: Text('Kept only on this phone, so every piece can show your size.', style: context.texts.bodySmall)),
            ],
          ),
        ],
      );
}

class _Departments extends StatelessWidget {
  const _Departments({required this.chosen, required this.onChosen});

  final Department chosen;
  final ValueChanged<Department> onChosen;

  @override
  Widget build(BuildContext context) => Container(
        height: 48,
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(99), border: Border.all(color: context.brand.ink.withValues(alpha: .15))),
        child: Stack(
          children: [
            AnimatedAlign(
              duration: Motion.base,
              curve: Motion.enter,
              alignment: Alignment(chosen == Department.women ? -1 : 1, 0),
              child: FractionallySizedBox(widthFactor: .5, heightFactor: 1, child: DecoratedBox(decoration: BoxDecoration(color: Gold.base, borderRadius: BorderRadius.circular(99)))),
            ),
            Row(
              children: [
                for (final (department, label) in const [(Department.women, 'Women'), (Department.men, 'Men')])
                  Expanded(
                    child: Semantics(
                      button: true,
                      selected: department == chosen,
                      child: GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onTap: department == chosen ? null : () => onChosen(department),
                        child: Center(child: Text(label, style: context.texts.titleSmall?.copyWith(color: department == chosen ? Gold.ink : context.brand.muted))),
                      ),
                    ),
                  ),
              ],
            ),
          ],
        ),
      );
}

class _Measure extends StatelessWidget {
  const _Measure({required this.label, required this.value, required this.shown, required this.unit, required this.limits, required this.onChanged, required this.units});

  final String label;
  final int value;
  final String shown;
  final String unit;
  final ({int min, int max}) limits;
  final ValueChanged<int> onChanged;
  final Widget units;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [GoldLabel(label), units]),
          Text.rich(TextSpan(text: shown, style: context.texts.headlineMedium?.copyWith(fontWeight: FontWeight.w400), children: [TextSpan(text: ' $unit', style: context.texts.bodySmall)])),
          Row(
            children: [
              RoundButton(icon: Icons.remove, label: 'Less ${label.toLowerCase()}', size: 36, iconSize: 17, onPressed: value > limits.min ? () => onChanged(value - 1) : null),
              Expanded(
                child: SliderTheme(
                  data: SliderThemeData(
                    trackHeight: 3,
                    activeTrackColor: Gold.base,
                    inactiveTrackColor: context.brand.ink.withValues(alpha: .15),
                    thumbColor: Gold.base,
                    overlayColor: Gold.base.withValues(alpha: .18),
                    overlayShape: const RoundSliderOverlayShape(overlayRadius: 18),
                    thumbShape: const RoundSliderThumbShape(enabledThumbRadius: 10),
                  ),
                  child: Slider(
                    value: value.toDouble(),
                    min: limits.min.toDouble(),
                    max: limits.max.toDouble(),
                    semanticFormatterCallback: (_) => '$label $shown $unit',
                    onChanged: (next) => next.round() == value ? null : onChanged(next.round()),
                  ),
                ),
              ),
              RoundButton(icon: Icons.add, label: 'More ${label.toLowerCase()}', size: 36, iconSize: 17, onPressed: value < limits.max ? () => onChanged(value + 1) : null),
            ],
          ),
        ],
      );
}

/// Step 2: only the parts of the body that matter for this piece.
class ShapeStep extends StatelessWidget {
  const ShapeStep({super.key, required this.body, required this.wear, required this.onChanged});

  final Body body;
  final Wear wear;
  final ValueChanged<Body> onChanged;

  int _buildOf(ShapeArea area) => switch (area) { ShapeArea.chest => body.chest, ShapeArea.stomach => body.stomach, ShapeArea.hips => body.hips, ShapeArea.legs => body.legs };
  Body _with(ShapeArea area, int build) => switch (area) {
        ShapeArea.chest => body.copyWith(chest: build),
        ShapeArea.stomach => body.copyWith(stomach: build),
        ShapeArea.hips => body.copyWith(hips: build),
        ShapeArea.legs => body.copyWith(legs: build),
      };

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const StepTitle('Your shape', 'Only what matters for this piece. Not sure? Leave it at average.'),
          for (final area in ShapeArea.askedFor(wear)) ...[
            const SizedBox(height: 16),
            GoldLabel(area.label),
            const SizedBox(height: 8),
            Row(
              children: [
                for (final build in const [-1, 0, 1]) ...[
                  if (build > -1) const SizedBox(width: 10),
                  Expanded(
                    child: ChoiceTile(
                      isChosen: _buildOf(area) == build,
                      onTap: () => onChanged(_with(area, build)),
                      child: Column(
                        children: [
                          Glyph.shape(area, build),
                          const SizedBox(height: 4),
                          Text(area.words[build + 1], maxLines: 1, style: context.texts.bodyMedium?.copyWith(fontWeight: _buildOf(area) == build ? FontWeight.w700 : null, color: _buildOf(area) == build ? null : context.brand.muted)),
                        ],
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ],
        ],
      );
}

const Map<FitPreference, Map<Wear, String>> _preferenceTexts = {
  FitPreference.close: {Wear.top: 'Follows the body. Sharp and neat.', Wear.bottom: 'Snug at the waist and slim on the leg.', Wear.dress: 'Follows your curves.'},
  FitPreference.designed: {Wear.top: 'The shape the designer had in mind.', Wear.bottom: 'Sits at the waist the way it was cut.', Wear.dress: 'The shape the designer had in mind.'},
  FitPreference.relaxed: {Wear.top: 'Room to move and to layer underneath.', Wear.bottom: 'Easy waist and room in the leg.', Wear.dress: 'Loose and easy to move in.'},
};

/// Step 3: close, as designed or relaxed.
class PreferenceStep extends StatelessWidget {
  const PreferenceStep({super.key, required this.value, required this.wear, required this.onChanged});

  final FitPreference value;
  final Wear wear;
  final ValueChanged<FitPreference> onChanged;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const StepTitle('How do you like it to fit?', 'We choose the size around the way you wear it.'),
          const SizedBox(height: 8),
          for (final preference in FitPreference.values)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: ChoiceTile(
                isChosen: preference == value,
                onTap: () => onChanged(preference),
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                child: Row(
                  children: [
                    Glyph.piece(wear, preference),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(preference.label, style: context.texts.titleMedium),
                          const SizedBox(height: 2),
                          Text(_preferenceTexts[preference]![wear]!, style: context.texts.bodyMedium?.copyWith(color: context.brand.muted)),
                        ],
                      ),
                    ),
                    Icon(preference == value ? Icons.check_circle_rounded : Icons.circle_outlined, color: preference == value ? Gold.base : context.brand.ink.withValues(alpha: .25)),
                  ],
                ),
              ),
            ),
        ],
      );
}
