import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';
import '../../app/window.dart';
import '../../shared/animations/press_scale.dart';
import 'assistant_sheet.dart';

/// Opens the shopping assistant. The admin decides whether it is offered.
class AssistantButton extends StatelessWidget {
  const AssistantButton({super.key});

  @override
  Widget build(BuildContext context) => PressScale(
        label: 'Shopping assistant',
        scale: .9,
        onTap: () => showModalBottomSheet<void>(
          context: context,
          anchorPoint: handSide,
          isScrollControlled: true,
          useSafeArea: true,
          builder: (_) => const FractionallySizedBox(heightFactor: .85, child: AssistantSheet()),
        ),
        child: Container(
          width: 52,
          height: 52,
          decoration: const BoxDecoration(shape: BoxShape.circle, color: Gold.base, boxShadow: [BoxShadow(color: Color(0x40000000), blurRadius: 14, offset: Offset(0, 5))]),
          child: const Icon(Icons.chat_bubble_outline_rounded, color: Gold.ink),
        ),
      );
}
