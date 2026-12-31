import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../app/theme/brand.dart';
import '../animations/press_scale.dart';

/// Five stars to tap.
class StarPicker extends StatelessWidget {
  const StarPicker({super.key, required this.value, required this.onChanged, this.isSmall = false});

  static const List<String> _words = ['', 'Poor', 'Not great', 'Okay', 'Good', 'Excellent'];

  final int value;
  final ValueChanged<int> onChanged;
  final bool isSmall;

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (var star = 1; star < _words.length; star++)
            Semantics(
              selected: star == value,
              child: PressScale(
                label: '$star ${star == 1 ? 'star' : 'stars'}, ${_words[star]}',
                scale: .8,
                onTap: () {
                  HapticFeedback.selectionClick();
                  onChanged(star);
                },
                child: SizedBox(
                  width: isSmall ? 36 : 44,
                  height: 44,
                  child: TweenAnimationBuilder<double>(
                    key: ValueKey(star <= value),
                    tween: Tween(begin: star <= value && !context.isStill ? .5 : 1, end: 1),
                    duration: Duration(milliseconds: 300 + star * 40),
                    curve: Curves.elasticOut,
                    builder: (_, scale, child) => Transform.scale(scale: scale, child: child),
                    child: Icon(star <= value ? Icons.star_rounded : Icons.star_outline_rounded, size: isSmall ? 25 : 34, color: star <= value ? Gold.base : context.brand.ink.withValues(alpha: .28)),
                  ),
                ),
              ),
            ),
          if (!isSmall && value > 0) ...[const SizedBox(width: 8), Text(_words[value], style: context.texts.titleSmall)],
        ],
      );
}
