import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'brand.dart';

/// The website asks for a serif; on Android that is Noto Serif, which every phone has.
const String _serif = 'serif';

ThemeData buildTheme(Brightness brightness) {
  final isDark = brightness == Brightness.dark;
  final brand = isDark ? Brand.dark : Brand.light;
  final colors = ColorScheme.fromSeed(seedColor: Gold.base, brightness: brightness).copyWith(
    primary: Gold.base,
    onPrimary: Gold.ink,
    secondary: brand.accent,
    surface: brand.background,
    onSurface: brand.ink,
    onSurfaceVariant: brand.muted,
    surfaceContainerHighest: brand.surface2,
    outline: brand.border,
    outlineVariant: brand.border,
    error: brand.danger,
  );
  TextStyle style(double size, {FontWeight weight = FontWeight.w400, double height = 1.4, Color? color}) =>
      TextStyle(fontFamily: _serif, fontSize: size, fontWeight: weight, height: height, color: color ?? brand.ink);
  final texts = TextTheme(
    displaySmall: style(34, weight: FontWeight.w600, height: 1.15),
    headlineMedium: style(28, weight: FontWeight.w600, height: 1.2),
    headlineSmall: style(23, weight: FontWeight.w600, height: 1.2),
    titleLarge: style(20, weight: FontWeight.w600, height: 1.25),
    titleMedium: style(16, weight: FontWeight.w600, height: 1.3),
    titleSmall: style(14, weight: FontWeight.w600, height: 1.3),
    bodyLarge: style(16),
    bodyMedium: style(14),
    bodySmall: style(12.5, color: brand.muted),
    labelLarge: style(13, weight: FontWeight.w700),
    labelMedium: style(12, weight: FontWeight.w600),
    labelSmall: style(11, weight: FontWeight.w600),
  );
  OutlineInputBorder field(Color color, [double width = 1]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: color, width: width));

  return ThemeData(
    brightness: brightness,
    fontFamily: _serif,
    colorScheme: colors,
    scaffoldBackgroundColor: brand.background,
    textTheme: texts,
    extensions: [brand],
    splashFactory: InkSparkle.splashFactory,
    dividerTheme: DividerThemeData(color: brand.border, space: 1, thickness: 1),
    iconTheme: IconThemeData(color: brand.ink, size: 22),
    appBarTheme: AppBarTheme(
      backgroundColor: brand.background,
      foregroundColor: brand.ink,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: .5,
      shadowColor: brand.border,
      centerTitle: false,
      titleTextStyle: texts.titleLarge,
      systemOverlayStyle: overlayFor(brightness),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: brand.background,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      dragHandleColor: brand.ink.withValues(alpha: .2),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(26))),
      clipBehavior: Clip.antiAlias,
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: brand.background,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(26)),
      titleTextStyle: texts.titleLarge,
      contentTextStyle: texts.bodyMedium?.copyWith(color: brand.muted),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: isDark ? brand.surface2 : const Color(0xFF17150F),
      contentTextStyle: texts.bodyMedium?.copyWith(color: const Color(0xFFF4F2EE)),
      actionTextColor: Gold.soft,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: brand.card,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
      hintStyle: texts.bodyMedium?.copyWith(color: brand.ink.withValues(alpha: .4)),
      errorStyle: texts.bodySmall?.copyWith(color: brand.danger),
      errorMaxLines: 3,
      border: field(brand.ink.withValues(alpha: .16)),
      enabledBorder: field(brand.ink.withValues(alpha: .16)),
      disabledBorder: field(brand.border),
      focusedBorder: field(Gold.base, 1.6),
      errorBorder: field(brand.danger),
      focusedErrorBorder: field(brand.danger, 1.6),
    ),
    checkboxTheme: CheckboxThemeData(
      fillColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? Gold.base : Colors.transparent),
      checkColor: const WidgetStatePropertyAll(Gold.ink),
      side: BorderSide(color: brand.ink.withValues(alpha: .35), width: 1.5),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(5)),
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(color: Gold.base, linearTrackColor: brand.border),
    textSelectionTheme: TextSelectionThemeData(cursorColor: Gold.base, selectionColor: Gold.base.withValues(alpha: .3), selectionHandleColor: Gold.base),
    pageTransitionsTheme: const PageTransitionsTheme(builders: {TargetPlatform.android: PredictiveBackPageTransitionsBuilder()}),
  );
}

/// Dark icons in the phone's bars on the light theme, light ones on the dark theme.
SystemUiOverlayStyle overlayFor(Brightness brightness) {
  final icons = brightness == Brightness.dark ? Brightness.light : Brightness.dark;
  return SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    systemNavigationBarColor: Colors.transparent,
    statusBarIconBrightness: icons,
    systemNavigationBarIconBrightness: icons,
    systemNavigationBarContrastEnforced: false,
  );
}
