import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';

/// Gives a little under the finger, like everything that can be pressed in the shop. With a mouse, a keyboard or the
/// pointer of Android XR it also shows what is about to be pressed.
class PressScale extends StatefulWidget {
  const PressScale({super.key, required this.child, this.onTap, this.onLongPress, this.longPressHint, this.scale = .97, this.label});

  final Widget child;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;

  /// Said by a screen reader: "double tap and hold to …".
  final String? longPressHint;
  final double scale;
  final String? label;

  @override
  State<PressScale> createState() => _PressScaleState();
}

class _PressScaleState extends State<PressScale> {
  static const double _pointedAt = 1.02;

  final _KeyboardFocus _focus = _KeyboardFocus();
  bool _isDown = false;
  bool _isPointedAt = false;
  bool _isFocused = false;

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  void _set(bool isDown) {
    if (widget.onTap != null && _isDown != isDown) setState(() => _isDown = isDown);
  }

  @override
  Widget build(BuildContext context) => Semantics(
        button: widget.onTap != null,
        label: widget.label,
        excludeSemantics: widget.label != null,
        // The child's own actions are left out together with its words.
        onTap: widget.label == null ? null : widget.onTap,
        onLongPress: widget.label == null ? null : widget.onLongPress,
        onLongPressHint: widget.longPressHint,
        child: FocusableActionDetector(
          enabled: widget.onTap != null,
          focusNode: _focus,
          includeFocusSemantics: false,
          mouseCursor: SystemMouseCursors.click,
          actions: {ActivateIntent: CallbackAction<ActivateIntent>(onInvoke: (_) => widget.onTap?.call())},
          onShowHoverHighlight: (isPointedAt) => setState(() => _isPointedAt = isPointedAt),
          onShowFocusHighlight: (isFocused) => setState(() => _isFocused = isFocused),
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: widget.onTap,
            onLongPress: widget.onLongPress,
            onSecondaryTap: widget.onLongPress,
            onTapDown: (_) => _set(true),
            onTapUp: (_) => _set(false),
            onTapCancel: () => _set(false),
            child: AnimatedScale(
              scale: _isDown ? widget.scale : (_isPointedAt && !context.isStill ? _pointedAt : 1),
              duration: Motion.fast,
              curve: Motion.enter,
              child: DecoratedBox(
                position: DecorationPosition.foreground,
                decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), border: _isFocused ? Border.all(color: Gold.base, width: 2) : null),
                child: widget.child,
              ),
            ),
          ),
        ),
      );
}

/// Only a real keyboard stops here. "Next" on the phone's own keyboard goes on to the next field, as before.
class _KeyboardFocus extends FocusNode {
  @override
  bool get skipTraversal => FocusManager.instance.highlightMode == FocusHighlightMode.touch;

  /// Focus widgets copy the first answer back, which would make it final.
  @override
  set skipTraversal(bool value) {}
}
