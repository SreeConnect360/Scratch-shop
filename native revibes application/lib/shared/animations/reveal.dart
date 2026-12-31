import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';

/// Rises into place once, when it is first built. Lists build their parts as they come into view.
class Reveal extends StatelessWidget {
  const Reveal({super.key, required this.child, this.order = 0});

  /// Later ones start a moment later.
  final int order;
  final Widget child;

  static const int _stagger = 45;
  static const int _mostSteps = 8;
  static const double _distance = 16;

  @override
  Widget build(BuildContext context) {
    if (context.isStill) return child;
    final wait = order.clamp(0, _mostSteps) * _stagger;
    final total = wait + Motion.slow.inMilliseconds;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: Duration(milliseconds: total),
      curve: Interval(wait / total, 1, curve: Motion.enter),
      child: child,
      builder: (_, shown, child) => Opacity(opacity: shown, child: Transform.translate(offset: Offset(0, (1 - shown) * _distance), child: child)),
    );
  }
}

/// Shakes when [count] changes, to point at what went wrong.
class Shake extends StatelessWidget {
  const Shake({super.key, required this.count, required this.child});

  final int count;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (count == 0 || context.isStill) return child;
    return TweenAnimationBuilder<double>(
      key: ValueKey(count),
      tween: Tween(begin: 1, end: 0),
      duration: Motion.slow,
      child: child,
      builder: (_, left, child) {
        // Four swings that die out.
        final swing = left * 7 * ((left * 8).floor().isEven ? 1 : -1);
        return Transform.translate(offset: Offset(swing, 0), child: child);
      },
    );
  }
}

/// A circle and a tick that draw themselves.
class SuccessTick extends StatelessWidget {
  const SuccessTick({super.key, this.size = 72, this.color});

  final double size;

  /// The accent colour when it is not given.
  final Color? color;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
        tween: Tween(begin: context.isStill ? 1 : 0, end: 1),
        duration: const Duration(milliseconds: 750),
        curve: Curves.easeInOutCubic,
        builder: (_, drawn, _) => CustomPaint(size: Size.square(size), painter: _TickPainter(drawn, color ?? context.brand.accent)),
      );
}

class _TickPainter extends CustomPainter {
  const _TickPainter(this.drawn, this.color);

  final double drawn;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final pen = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = size.width * .055
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final circle = (drawn / .6).clamp(0.0, 1.0);
    canvas.drawArc((Offset.zero & size).deflate(size.width * .05), -1.57, 6.2832 * circle, false, pen);
    final tick = Path()
      ..moveTo(size.width * .3, size.height * .52)
      ..lineTo(size.width * .45, size.height * .66)
      ..lineTo(size.width * .71, size.height * .37);
    final line = tick.computeMetrics().first;
    canvas.drawPath(line.extractPath(0, line.length * ((drawn - .5) / .5).clamp(0.0, 1.0)), pen);
  }

  @override
  bool shouldRepaint(_TickPainter old) => old.drawn != drawn || old.color != color;
}
