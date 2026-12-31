import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';

/// Cart, address, payment: where the shopper is on the way to an order.
class StepsBar extends StatelessWidget {
  const StepsBar(this.current, {super.key});

  static const List<String> _steps = ['Cart', 'Address', 'Payment'];

  static const double _roomForNames = 340;

  final int current;

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Step ${current + 1} of ${_steps.length}: ${_steps[current]}',
        excludeSemantics: true,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Row(
            children: [
              for (final (index, step) in _steps.indexed) ...[
                if (index > 0)
                  Expanded(
                    child: AnimatedContainer(
                      duration: Motion.base,
                      height: 1.5,
                      margin: const EdgeInsets.symmetric(horizontal: 8),
                      color: index <= current ? Gold.base : context.brand.border,
                    ),
                  ),
                AnimatedContainer(
                  duration: Motion.base,
                  width: 24,
                  height: 24,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: index <= current ? Gold.base : context.brand.surface2),
                  child: index < current
                      ? const Icon(Icons.check_rounded, size: 15, color: Gold.ink)
                      : Text('${index + 1}', style: context.texts.labelSmall?.copyWith(color: index == current ? Gold.ink : context.brand.muted)),
                ),
                const SizedBox(width: 6),
                // Only the open step keeps its name when there is little room.
                if (index == current || MediaQuery.sizeOf(context).width >= _roomForNames * MediaQuery.textScalerOf(context).scale(1)) Text(step, style: context.texts.labelMedium?.copyWith(color: index <= current ? context.brand.ink : context.brand.muted)),
              ],
            ],
          ),
        ),
      );
}
