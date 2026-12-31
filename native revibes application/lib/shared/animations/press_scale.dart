import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';

/// Gives a little under the finger, like everything that can be pressed in the shop.
class PressScale extends StatefulWidget {
  const PressScale({super.key, required this.child, this.onTap, this.scale = .97, this.label});

  final Widget child;
  final VoidCallback? onTap;
  final double scale;
  final String? label;

  @override
  State<PressScale> createState() => _PressScaleState();
}

class _PressScaleState extends State<PressScale> {
  bool _isDown = false;

  void _set(bool isDown) {
    if (widget.onTap != null && _isDown != isDown) setState(() => _isDown = isDown);
  }

  @override
  Widget build(BuildContext context) => Semantics(
        button: widget.onTap != null,
        label: widget.label,
        excludeSemantics: widget.label != null,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: widget.onTap,
          onTapDown: (_) => _set(true),
          onTapUp: (_) => _set(false),
          onTapCancel: () => _set(false),
          child: AnimatedScale(scale: _isDown ? widget.scale : 1, duration: Motion.fast, curve: Motion.enter, child: widget.child),
        ),
      );
}
