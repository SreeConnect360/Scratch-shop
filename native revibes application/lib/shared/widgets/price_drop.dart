import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';

/// "↓20%" beside a price. The arrow is drawn, because the one in the font is too thin to see at this size.
class PriceDrop extends StatelessWidget {
  const PriceDrop(this.percent, {super.key, this.size = 11});

  final int percent;

  /// Of the letters; the arrow follows it.
  final double size;

  @override
  Widget build(BuildContext context) {
    final color = context.brand.success;
    final height = MediaQuery.textScalerOf(context).scale(size) * 1.05;
    return Semantics(
      label: '$percent% off',
      excludeSemantics: true,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          CustomPaint(size: Size(height, height), painter: _DownArrow(color)),
          SizedBox(width: size * .2),
          Text('$percent%', style: context.texts.labelSmall?.copyWith(fontSize: size, color: color, fontWeight: FontWeight.w800)),
        ],
      ),
    );
  }
}

/// A solid arrow: a thick stem and a head as wide as the arrow is tall.
class _DownArrow extends CustomPainter {
  const _DownArrow(this.color);

  static const double _stem = .32;
  static const double _neck = .46;

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final Size(:width, :height) = size;
    final (left, right, neck) = (width * (1 - _stem) / 2, width * (1 + _stem) / 2, height * _neck);
    final arrow = Path()
      ..moveTo(left, 0)
      ..lineTo(right, 0)
      ..lineTo(right, neck)
      ..lineTo(width, neck)
      ..lineTo(width / 2, height)
      ..lineTo(0, neck)
      ..lineTo(left, neck)
      ..close();
    canvas
      ..drawPath(arrow, Paint()..color = color)
      // Takes the sharp points off.
      ..drawPath(
        arrow,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = width * .08
          ..strokeJoin = StrokeJoin.round,
      );
  }

  @override
  bool shouldRepaint(_DownArrow old) => old.color != color;
}
