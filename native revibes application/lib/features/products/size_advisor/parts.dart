import 'package:flutter/material.dart';

import '../../../app/theme/brand.dart';
import '../../../shared/animations/press_scale.dart';

/// Small gold words above a value.
class GoldLabel extends StatelessWidget {
  const GoldLabel(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Text(text.toUpperCase(), style: context.texts.labelSmall?.copyWith(color: context.brand.accent, letterSpacing: 1.2, fontWeight: FontWeight.w700));
}

class StepTitle extends StatelessWidget {
  const StepTitle(this.title, this.text, {super.key});

  final String title;
  final String text;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(header: true, child: Text(title, style: context.texts.headlineSmall)),
          const SizedBox(height: 4),
          Text(text, style: context.texts.bodyMedium?.copyWith(color: context.brand.muted)),
        ],
      );
}

/// cm or ft, kg or lbs. The one in use has a gold line under it.
class UnitSwitch extends StatelessWidget {
  const UnitSwitch({super.key, required this.units, required this.isSecond, required this.onChanged});

  final (String, String) units;
  final bool isSecond;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (final (index, unit) in [units.$1, units.$2].indexed)
            Semantics(
              selected: isSecond == (index == 1),
              child: InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: () => onChanged(index == 1),
                child: Container(
                  constraints: const BoxConstraints(minWidth: 40, minHeight: 36),
                  alignment: Alignment.center,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(unit.toUpperCase(), style: context.texts.labelMedium?.copyWith(color: isSecond == (index == 1) ? null : context.brand.muted)),
                      const SizedBox(height: 3),
                      AnimatedContainer(duration: Motion.base, width: isSecond == (index == 1) ? 24 : 0, height: 2, color: Gold.base),
                    ],
                  ),
                ),
              ),
            ),
        ],
      );
}

/// A box that can be chosen; the chosen one has a gold edge.
class ChoiceTile extends StatelessWidget {
  const ChoiceTile({super.key, required this.isChosen, required this.onTap, required this.child, this.padding = const EdgeInsets.all(8)});

  final bool isChosen;
  final VoidCallback onTap;
  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Semantics(
        selected: isChosen,
        child: PressScale(
          onTap: onTap,
          child: AnimatedContainer(
            duration: Motion.fast,
            padding: padding,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              color: isChosen ? Gold.base.withValues(alpha: .12) : Colors.transparent,
              border: Border.all(width: 1.6, color: isChosen ? Gold.base : context.brand.ink.withValues(alpha: .1)),
            ),
            child: child,
          ),
        ),
      );
}
