import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../app/navigation.dart';
import '../../app/theme/app_theme.dart';
import '../../app/theme/brand.dart';
import '../../shared/animations/reveal.dart';

/// An order the server has recorded.
class PlacedOrder {
  const PlacedOrder({required this.id});

  final String id;
}

/// The screen turns green, the tick draws itself and a little confetti flies once.
class OrderPlacedPage extends StatefulWidget {
  const OrderPlacedPage({super.key, required this.placed});

  final PlacedOrder placed;

  @override
  State<OrderPlacedPage> createState() => _OrderPlacedPageState();
}

class _OrderPlacedPageState extends State<OrderPlacedPage> with SingleTickerProviderStateMixin {
  static const Duration _length = Duration(milliseconds: 2400);
  static const Duration _secondBeat = Duration(milliseconds: 140);

  late final AnimationController _time = AnimationController(vsync: this, duration: _length);
  late final Animation<Color?> _background = TweenSequence<Color?>([
    TweenSequenceItem(tween: ColorTween(begin: const Color(0xFF17130A), end: const Color(0xFF8A6A14)), weight: 45),
    TweenSequenceItem(tween: ColorTween(begin: const Color(0xFF8A6A14), end: const Color(0xFF047857)), weight: 55),
  ]).animate(CurvedAnimation(parent: _time, curve: const Interval(0, .42, curve: Curves.easeInOut)));

  @override
  void initState() {
    super.initState();
    unawaited(_buzz());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_time.isAnimating || _time.isCompleted) return;
    if (context.isStill) {
      _time.value = 1;
    } else {
      unawaited(_time.forward());
    }
  }

  /// Two beats, as after a payment at a till. Phones without a motor do nothing.
  static Future<void> _buzz() async {
    await HapticFeedback.mediumImpact();
    await Future<void>.delayed(_secondBeat);
    await HapticFeedback.heavyImpact();
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  void _openOrder() {
    context.go('/');
    context.openPage('/orders/${Uri.encodeComponent(widget.placed.id)}');
  }

  @override
  Widget build(BuildContext context) => PopScope(
        // Back must never lead to a payment that is already done.
        canPop: false,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) context.go('/');
        },
        child: AnnotatedRegion<SystemUiOverlayStyle>(
          value: overlayFor(Brightness.dark),
          child: AnimatedBuilder(
            animation: _time,
            builder: (context, child) => Scaffold(
              backgroundColor: _background.value,
              body: Stack(
                fit: StackFit.expand,
                children: [
                  if (!context.isStill) IgnorePointer(child: CustomPaint(painter: _Confetti(_time.value))),
                  child!,
                ],
              ),
            ),
            child: SafeArea(child: _words(context)),
          ),
        ),
      );

  Widget _words(BuildContext context) => Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(28),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: formWidth),
            child: Column(
              children: [
                const SuccessTick(size: 116, color: Colors.white),
                const SizedBox(height: 30),
                Reveal(order: 5, child: Semantics(header: true, child: Text('Order placed', textAlign: TextAlign.center, style: context.texts.displaySmall?.copyWith(color: Colors.white)))),
                const SizedBox(height: 10),
                Reveal(
                  order: 6,
                  child: Text('Thank you. Your order number is ${widget.placed.id}.', textAlign: TextAlign.center, style: context.texts.bodyLarge?.copyWith(color: Colors.white.withValues(alpha: .88))),
                ),
                const SizedBox(height: 36),
                Reveal(
                  order: 8,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: const Color(0xFF064E3B), minimumSize: const Size.fromHeight(50)),
                        onPressed: _openOrder,
                        child: const Text('See your order'),
                      ),
                      const SizedBox(height: 10),
                      OutlinedButton(
                        style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Color(0x80FFFFFF)), minimumSize: const Size.fromHeight(50)),
                        onPressed: () => context.go('/'),
                        child: const Text('Continue shopping'),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      );
}

/// Paper pieces that burst out from behind the tick and fall.
class _Confetti extends CustomPainter {
  const _Confetti(this.time);

  static const int _pieces = 46;
  static const double _start = .2;

  /// Spreads the pieces evenly without looking arranged.
  static const double _turn = 2.399963;
  static const List<Color> _colors = [Color(0xFFD4AF37), Color(0xFFF5E6B8), Color(0xFF34D399), Color(0xFFFB7185), Color(0xFF60A5FA), Colors.white];

  final double time;

  @override
  void paint(Canvas canvas, Size size) {
    final passed = ((time - _start) / (1 - _start)).clamp(0.0, 1.0);
    if (passed == 0 || passed == 1) return;
    final origin = Offset(size.width / 2, size.height * .32);
    final flight = Curves.easeOutCubic.transform(passed);
    final paper = Paint();
    for (var index = 0; index < _pieces; index++) {
      final angle = index * _turn;
      final reach = size.shortestSide * (.22 + (index * 7 % 13) / 13 * .5);
      final fall = size.height * .3 * passed * passed;
      final fade = passed < .6 ? 1.0 : 1 - (passed - .6) / .4;
      paper.color = _colors[index % _colors.length].withValues(alpha: fade);
      canvas
        ..save()
        ..translate(origin.dx + cos(angle) * reach * flight, origin.dy + sin(angle) * reach * flight + fall)
        ..rotate(angle + passed * (index.isEven ? 9 : -9));
      if (index % 3 == 0) {
        canvas.drawCircle(Offset.zero, 4, paper);
      } else {
        canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromCenter(center: Offset.zero, width: 6, height: 12), const Radius.circular(1.5)), paper);
      }
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_Confetti old) => old.time != time;
}
