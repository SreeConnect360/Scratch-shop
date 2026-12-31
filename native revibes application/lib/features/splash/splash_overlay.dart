import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';

/// The start of the app: the mark alone, in the middle of a background that changes colour. The shop loads underneath,
/// so this only covers time that was needed anyway.
class SplashOverlay extends StatefulWidget {
  const SplashOverlay({super.key, required this.child, required this.onDone});

  final Widget child;
  final VoidCallback onDone;

  @override
  State<SplashOverlay> createState() => _SplashOverlayState();
}

class _SplashOverlayState extends State<SplashOverlay> with SingleTickerProviderStateMixin {
  static const Duration _length = Duration(milliseconds: 1700);
  static const Duration _stillLength = Duration(milliseconds: 500);

  /// Starts on the colour of Android's own start screen, so the change is seamless.
  static const List<Color> _colors = [Color(0xFFF9FAFB), Color(0xFFF6E7C6), Color(0xFFEFCFC2), Color(0xFFCFDCD2), Color(0xFF15120D)];

  static const double _markHeight = 116;

  late final AnimationController _time = AnimationController(vsync: this, duration: _length);
  bool _isDone = false;

  late final Animation<Color?> _background = TweenSequence<Color?>([
    for (var step = 0; step < _colors.length - 1; step++) TweenSequenceItem(tween: ColorTween(begin: _colors[step], end: _colors[step + 1]), weight: 1),
  ]).animate(CurvedAnimation(parent: _time, curve: const Interval(.04, .8, curve: Curves.easeInOut)));
  late final Animation<double> _mark = TweenSequence<double>([
    TweenSequenceItem(tween: Tween(begin: .9, end: 1.08).chain(CurveTween(curve: Curves.easeOutCubic)), weight: 40),
    TweenSequenceItem(tween: Tween(begin: 1.08, end: 1.0).chain(CurveTween(curve: Curves.easeInOut)), weight: 45),
    TweenSequenceItem(tween: Tween(begin: 1.0, end: 1.5).chain(CurveTween(curve: Curves.easeInCubic)), weight: 15),
  ]).animate(_time);
  late final Animation<double> _leave = Tween<double>(begin: 1, end: 0).animate(CurvedAnimation(parent: _time, curve: const Interval(.86, 1, curve: Curves.easeIn)));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_time.isAnimating || _isDone) return;
    if (context.isStill) _time.duration = _stillLength;
    _time.forward().whenComplete(() {
      if (!mounted) return;
      setState(() => _isDone = true);
      widget.onDone();
    });
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Stack(
        textDirection: TextDirection.ltr,
        children: [
          widget.child,
          if (!_isDone)
            Positioned.fill(
              child: Semantics(
                label: 'ReeVibes is opening',
                child: AnimatedBuilder(
                  animation: _time,
                  builder: (_, _) => Opacity(
                    opacity: _leave.value,
                    child: ColoredBox(
                      color: _background.value ?? _colors.first,
                      child: Center(child: Transform.scale(scale: _mark.value, child: Image.asset('assets/images/mark.png', height: _markHeight))),
                    ),
                  ),
                ),
              ),
            ),
        ],
      );
}
