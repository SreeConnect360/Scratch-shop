import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';
import '../animations/press_scale.dart';

/// The shop's main button.
class GoldButton extends StatelessWidget {
  const GoldButton({super.key, required this.label, required this.onPressed, this.icon, this.isBusy = false, this.isCompact = false, this.isWide = false});

  final String label;
  final VoidCallback? onPressed;
  final Widget? icon;
  final bool isBusy;
  final bool isCompact;
  final bool isWide;

  @override
  Widget build(BuildContext context) => _Pill(
        label: label,
        onPressed: onPressed,
        icon: icon,
        isBusy: isBusy,
        isCompact: isCompact,
        isWide: isWide,
        ink: Gold.ink,
        decoration: BoxDecoration(gradient: Gold.sheen, borderRadius: BorderRadius.circular(99)),
      );
}

/// The quieter button beside it.
class LineButton extends StatelessWidget {
  const LineButton({super.key, required this.label, required this.onPressed, this.icon, this.isBusy = false, this.isCompact = false, this.isWide = false});

  final String label;
  final VoidCallback? onPressed;
  final Widget? icon;
  final bool isBusy;
  final bool isCompact;
  final bool isWide;

  @override
  Widget build(BuildContext context) => _Pill(
        label: label,
        onPressed: onPressed,
        icon: icon,
        isBusy: isBusy,
        isCompact: isCompact,
        isWide: isWide,
        ink: context.brand.ink,
        decoration: BoxDecoration(
          color: context.brand.card,
          borderRadius: BorderRadius.circular(99),
          border: Border.all(color: context.brand.ink.withValues(alpha: .18)),
        ),
      );
}

class _Pill extends StatelessWidget {
  const _Pill({required this.label, required this.onPressed, required this.icon, required this.isBusy, required this.isCompact, required this.isWide, required this.ink, required this.decoration});

  final String label;
  final VoidCallback? onPressed;
  final Widget? icon;
  final bool isBusy;
  final bool isCompact;
  final bool isWide;
  final Color ink;
  final BoxDecoration decoration;

  @override
  Widget build(BuildContext context) {
    final isOff = onPressed == null && !isBusy;
    final lead = isBusy ? SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2, color: ink)) : icon;
    return PressScale(
      onTap: isBusy ? null : onPressed,
      label: isBusy ? '$label, please wait' : label,
      child: AnimatedOpacity(
        opacity: isOff ? .5 : 1,
        duration: Motion.fast,
        child: Container(
          constraints: BoxConstraints(minHeight: isCompact ? 38 : 50, minWidth: isWide ? double.infinity : 0),
          padding: EdgeInsets.symmetric(horizontal: isCompact ? 16 : 24, vertical: 6),
          decoration: decoration,
          child: Row(
            mainAxisSize: isWide ? MainAxisSize.max : MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (lead != null) ...[IconTheme.merge(data: IconThemeData(color: ink, size: isCompact ? 15 : 18), child: lead), const SizedBox(width: 8)],
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: context.texts.labelLarge?.copyWith(color: ink, fontSize: isCompact ? 11.5 : 13.5, letterSpacing: .2),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A round button with only an icon. At least as large as a fingertip.
class RoundButton extends StatelessWidget {
  const RoundButton({super.key, required this.icon, required this.label, required this.onPressed, this.background, this.ink, this.size = 44, this.iconSize = 20});

  final IconData icon;
  final String label;
  final VoidCallback? onPressed;
  final Color? background;
  final Color? ink;
  final double size;
  final double iconSize;

  static const double _reach = 44;

  @override
  Widget build(BuildContext context) => PressScale(
        onTap: onPressed,
        label: label,
        scale: .86,
        child: Padding(
          padding: EdgeInsets.all(size < _reach ? (_reach - size) / 2 : 0),
          child: Container(
            width: size,
            height: size,
            decoration: BoxDecoration(shape: BoxShape.circle, color: background ?? Colors.transparent),
            child: Icon(icon, size: iconSize, color: (ink ?? context.brand.ink).withValues(alpha: onPressed == null ? .35 : 1)),
          ),
        ),
      );
}

/// Words that can be tapped.
class TextLink extends StatelessWidget {
  const TextLink({super.key, required this.label, required this.onPressed, this.color, this.icon});

  final String label;
  final VoidCallback? onPressed;
  final Color? color;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final ink = (color ?? context.brand.accent).withValues(alpha: onPressed == null ? .5 : 1);
    return InkWell(
      onTap: onPressed,
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 12),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icon != null) ...[Icon(icon, size: 16, color: ink), const SizedBox(width: 6)],
            Flexible(child: Text(label, style: context.texts.titleSmall?.copyWith(color: ink))),
          ],
        ),
      ),
    );
  }
}

/// Fewer or more of something.
class QuantityStepper extends StatelessWidget {
  const QuantityStepper({super.key, required this.value, required this.onChanged, this.min = 1, required this.max, this.what = 'quantity'});

  final int value;
  final int min;
  final int max;
  final String what;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) => DecoratedBox(
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(99), border: Border.all(color: context.brand.ink.withValues(alpha: .16))),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            RoundButton(icon: Icons.remove, label: 'Less $what', size: 34, iconSize: 17, onPressed: value > min ? () => onChanged(value - 1) : null),
            SizedBox(
              width: 26,
              child: AnimatedSwitcher(
                duration: Motion.fast,
                transitionBuilder: (child, shown) => ScaleTransition(scale: shown, child: child),
                child: Text('$value', key: ValueKey(value), textAlign: TextAlign.center, style: context.texts.titleSmall),
              ),
            ),
            RoundButton(icon: Icons.add, label: 'More $what', size: 34, iconSize: 17, onPressed: value < max ? () => onChanged(value + 1) : null),
          ],
        ),
      );
}
