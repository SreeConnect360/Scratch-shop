import 'package:flutter/material.dart';

import '../../../app/theme/brand.dart';
import '../../../data/rules/size_fit.dart';
import 'parts.dart';

/// The size we would choose, where the shopper stands between sizes, and how each part would sit.
class ResultStep extends StatelessWidget {
  const ResultStep({super.key, required this.advice, required this.viewed, required this.isSoldOut, required this.onView});

  final SizeAdvice advice;
  final String viewed;
  final bool Function(String size) isSoldOut;
  final ValueChanged<String> onView;

  @override
  Widget build(BuildContext context) {
    final best = advice.best;
    final shown = advice.fits.where((fit) => fit.size == viewed).firstOrNull ?? best;
    final isBest = shown.size == best.size;
    final muted = context.texts.bodyMedium?.copyWith(color: context.brand.muted);
    return Column(
      children: [
        GoldLabel(isBest ? 'Your size' : 'If you choose ${shown.size}'),
        const SizedBox(height: 12),
        _MatchRing(shown),
        const SizedBox(height: 12),
        Text('${shown.match}% FIT MATCH', style: context.texts.titleSmall?.copyWith(letterSpacing: 1.2)),
        const SizedBox(height: 6),
        ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 320),
          child: Text(isBest ? advice.explanation : 'We would choose ${best.size} for you, a ${best.match}% match.', textAlign: TextAlign.center, style: muted),
        ),
        if (isSoldOut(shown.size)) ...[
          const SizedBox(height: 6),
          Text('${shown.size} is sold out right now.', style: context.texts.titleSmall?.copyWith(color: context.brand.danger)),
        ],
        const SizedBox(height: 14),
        _SizeLine(advice: advice, shown: shown.size, isSoldOut: isSoldOut, onView: onView),
        const SizedBox(height: 4),
        Text('Tap a size to see how it would fit.', style: context.texts.bodySmall),
        const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Divider()),
        ExcludeSemantics(
          child: Padding(
            padding: const EdgeInsets.only(left: _AreaRow.nameWidth, right: _AreaRow.wordWidth),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [for (final word in const ['Small', 'Ideal', 'Big']) Text(word, style: context.texts.labelSmall?.copyWith(color: context.brand.muted, fontWeight: FontWeight.w400))],
            ),
          ),
        ),
        for (final area in shown.areas) _AreaRow(area),
      ],
    );
  }
}

class _MatchRing extends StatelessWidget {
  const _MatchRing(this.fit);

  final SizeFit fit;

  @override
  Widget build(BuildContext context) => SizedBox.square(
        dimension: 116,
        child: Stack(
          fit: StackFit.expand,
          children: [
            TweenAnimationBuilder<double>(
              tween: Tween(begin: 0, end: fit.match / 100),
              duration: context.isStill ? Duration.zero : const Duration(milliseconds: 900),
              curve: Motion.enter,
              builder: (_, match, _) => CircularProgressIndicator(value: match, strokeWidth: 4, strokeCap: StrokeCap.round, backgroundColor: context.brand.ink.withValues(alpha: .1)),
            ),
            Center(
              child: TweenAnimationBuilder<double>(
                key: ValueKey(fit.size),
                tween: Tween(begin: context.isStill ? 1 : .7, end: 1),
                duration: Motion.slow,
                curve: Curves.elasticOut,
                builder: (_, scale, child) => Transform.scale(scale: scale, child: child),
                child: Text(fit.size, style: context.texts.displaySmall),
              ),
            ),
          ],
        ),
      );
}

class _SizeLine extends StatelessWidget {
  const _SizeLine({required this.advice, required this.shown, required this.isSoldOut, required this.onView});

  final SizeAdvice advice;
  final String shown;
  final bool Function(String size) isSoldOut;
  final ValueChanged<String> onView;

  @override
  Widget build(BuildContext context) {
    final count = advice.fits.length;
    final you = ((advice.position + .5) / count).clamp(.02, .98);
    return Column(
      children: [
        ExcludeSemantics(
          child: SizedBox(
            height: 38,
            child: Stack(
              alignment: Alignment.bottomCenter,
              children: [
                Positioned(left: 0, right: 0, bottom: 8, child: Container(height: 1, color: context.brand.ink.withValues(alpha: .2))),
                TweenAnimationBuilder<double>(
                  tween: Tween(begin: .5, end: you),
                  duration: context.isStill ? Duration.zero : Motion.slow,
                  curve: Motion.enter,
                  builder: (_, place, child) => Align(alignment: Alignment(place * 2 - 1, 1), child: child),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text('You', style: context.texts.labelSmall?.copyWith(color: context.brand.accent, fontWeight: FontWeight.w700)),
                      Container(width: 17, height: 17, decoration: BoxDecoration(shape: BoxShape.circle, color: Gold.base, border: Border.all(color: Gold.base.withValues(alpha: .3), width: 4, strokeAlign: BorderSide.strokeAlignOutside))),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        Row(
          children: [
            for (final fit in advice.fits)
              Expanded(
                child: Semantics(
                  button: true,
                  selected: fit.size == shown,
                  child: InkWell(
                    borderRadius: BorderRadius.circular(12),
                    onTap: () => onView(fit.size),
                    child: AnimatedContainer(
                      duration: Motion.fast,
                      height: 44,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), color: Gold.base.withValues(alpha: fit.size == shown ? .16 : 0)),
                      child: Text(
                        fit.size,
                        style: context.texts.bodyMedium?.copyWith(
                          color: fit.size == shown ? null : context.brand.muted,
                          fontWeight: fit.size == shown ? FontWeight.w700 : null,
                          decoration: isSoldOut(fit.size) ? TextDecoration.lineThrough : null,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ],
    );
  }
}

class _AreaRow extends StatelessWidget {
  const _AreaRow(this.fit);

  static const double nameWidth = 90;
  static const double wordWidth = 84;

  /// A size and a half off is the end of the line.
  static const double _reach = 1.5;

  final AreaFit fit;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Row(
          children: [
            SizedBox(width: nameWidth, child: Text(fit.area.label, style: context.texts.bodyMedium?.copyWith(color: context.brand.muted))),
            Expanded(
              child: SizedBox(
                height: 14,
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    Container(height: 1, color: context.brand.ink.withValues(alpha: .2)),
                    Container(width: 1, height: 12, color: context.brand.ink.withValues(alpha: .5)),
                    TweenAnimationBuilder<double>(
                      tween: Tween(begin: 0, end: (fit.ease / _reach).clamp(-1, 1)),
                      duration: context.isStill ? Duration.zero : Motion.slow,
                      curve: Motion.enter,
                      builder: (_, place, child) => Align(alignment: Alignment(place, 0), child: child),
                      child: Container(width: 12, height: 12, decoration: BoxDecoration(shape: BoxShape.circle, color: fit.word == 'Ideal' ? Gold.base : context.brand.ink)),
                    ),
                  ],
                ),
              ),
            ),
            SizedBox(width: wordWidth, child: Text(fit.word, textAlign: TextAlign.end, style: context.texts.titleSmall)),
          ],
        ),
      );
}
