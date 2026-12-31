import 'dart:math';

import 'package:flutter/material.dart';

/// Gold is the same on both themes.
abstract final class Gold {
  static const Color base = Color(0xFFC8A96A);
  static const Color soft = Color(0xFFE4CFA3);
  static const Color deep = Color(0xFFA98A4F);
  static const Color ink = Color(0xFF0A0A0D);
  static const LinearGradient sheen = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [soft, base, deep], stops: [0, .55, 1]);
}

/// The website's colours for the light and the dark theme.
@immutable
class Brand extends ThemeExtension<Brand> {
  const Brand({required this.background, required this.ink, required this.surface, required this.surface2, required this.card, required this.muted, required this.border, required this.accent, required this.danger, required this.success});

  static const Brand light = Brand(
    background: Color(0xFFFAF9F7),
    ink: Color(0xFF000000),
    surface: Color(0xFFF1EFEB),
    surface2: Color(0xFFE9E6DF),
    card: Color(0xFFFFFFFF),
    muted: Color(0xB3000000),
    border: Color(0x171B1712),
    // Deeper than the brand's gold, which is too pale to read on a light background.
    accent: Color(0xFF7D6432),
    danger: Color(0xFFBE123C),
    success: Color(0xFF047857),
  );
  static const Brand dark = Brand(
    background: Color(0xFF0A0A0D),
    ink: Color(0xFFF4F2EE),
    surface: Color(0xFF141419),
    surface2: Color(0xFF1A1A24),
    card: Color(0xFF101015),
    muted: Color(0xA8F4F2EE),
    border: Color(0x1FFFFFFF),
    accent: Color(0xFFC8A96A),
    danger: Color(0xFFFB7185),
    success: Color(0xFF34D399),
  );

  final Color background;
  final Color ink;
  final Color surface;
  final Color surface2;
  final Color card;
  final Color muted;
  final Color border;
  final Color accent;
  final Color danger;
  final Color success;

  @override
  Brand copyWith() => this;

  @override
  Brand lerp(Brand? other, double t) {
    if (other == null) return this;
    Color mix(Color a, Color b) => Color.lerp(a, b, t)!;
    return Brand(
      background: mix(background, other.background),
      ink: mix(ink, other.ink),
      surface: mix(surface, other.surface),
      surface2: mix(surface2, other.surface2),
      card: mix(card, other.card),
      muted: mix(muted, other.muted),
      border: mix(border, other.border),
      accent: mix(accent, other.accent),
      danger: mix(danger, other.danger),
      success: mix(success, other.success),
    );
  }
}

extension BrandOf on BuildContext {
  Brand get brand => Theme.of(this).extension<Brand>()!;
  TextTheme get texts => Theme.of(this).textTheme;
  bool get isStill => MediaQuery.disableAnimationsOf(this);

  /// What the keyboard or the phone's own line at the bottom covers of a sheet.
  double get coveredBelow => max(MediaQuery.viewInsetsOf(this).bottom, MediaQuery.viewPaddingOf(this).bottom);
}

/// One rhythm for everything that moves.
abstract final class Motion {
  static const Duration fast = Duration(milliseconds: 160);
  static const Duration base = Duration(milliseconds: 260);
  static const Duration slow = Duration(milliseconds: 480);
  static const Curve enter = Curves.easeOutCubic;
  static const Curve exit = Curves.easeInCubic;
  static const Curve spring = Curves.easeOutBack;
}

/// Space at the sides of every page, and the widest a column of reading or forms gets on tablets.
const double pageMargin = 16;
const double formWidth = 560;
