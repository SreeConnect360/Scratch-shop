import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';

/// "↓20%" beside a price. The arrow is drawn, because the one in the font is hard to see at this size.
class PriceDrop extends StatelessWidget {
  const PriceDrop(this.percent, {super.key, this.size = 11});

  final int percent;

  /// Of the letters; the arrow follows it.
  final double size;

  @override
  Widget build(BuildContext context) {
    final color = context.brand.success;
    final height = MediaQuery.textScalerOf(context).scale(size) * .82;
    return Semantics(
      label: '$percent% off',
      excludeSemantics: true,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          CustomPaint(size: Size(height * .74, height), painter: _DownArrow(color)),
          SizedBox(width: size * .22),
          Text('$percent%', style: context.texts.labelSmall?.copyWith(fontSize: size, color: color, fontWeight: FontWeight.w700)),
        ],
      ),
    );
  }
}

/// A slim arrow with round ends.
class _DownArrow extends CustomPainter {
  const _DownArrow(this.color);

  static const double _line = .15;
  static const double _shoulder = .56;

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final Size(:width, :height) = size;
    final line = height * _line;
    final (middle, tip) = (width / 2, height - line / 2);
    canvas.drawPath(
      Path()
        ..moveTo(middle, line / 2)
        ..lineTo(middle, tip)
        ..moveTo(line / 2, height * _shoulder)
        ..lineTo(middle, tip)
        ..lineTo(width - line / 2, height * _shoulder),
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = line
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
  }

  @override
  bool shouldRepaint(_DownArrow old) => old.color != color;
}
