import 'dart:math';
import 'dart:ui' show DisplayFeatureState, DisplayFeatureType;

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';

/// How much room the app has. Ordinary phones, upright or lying, are [phone].
enum WindowSize {
  phone,

  /// The small outer screen of a closed flip phone, or a small part of a split screen.
  cover,

  /// An unfolded phone, a tablet, a desktop window or a panel in Android XR.
  wide,
}

/// The size of the window and, while the phone is half open, where it is folded. It follows every folding and resizing.
class WindowShape extends InheritedWidget {
  const WindowShape({super.key, required this.size, required this.hasColumns, required this.fold, required super.child});

  /// Android counts a window as wide from here on, measured on its shorter side.
  static const double _wide = 600;
  static const double _short = 480;

  /// Less than this leaves two columns beside the rail too narrow for their words.
  static const double _roomForColumns = 664;

  final WindowSize size;

  /// Whether two columns fit beside each other.
  final bool hasColumns;

  /// The line across a half-open phone. Null while it is flat or closed.
  final Rect? fold;

  static Widget measure({required Widget child}) => Builder(
        builder: (context) {
          final screen = MediaQuery.sizeOf(context);
          final isSmall = screen.width < _wide && screen.height < _short;
          final isWide = screen.shortestSide >= _wide;
          return WindowShape(
            size: isWide ? WindowSize.wide : (isSmall ? WindowSize.cover : WindowSize.phone),
            hasColumns: isWide && screen.width >= _roomForColumns,
            fold: _foldOf(context),
            child: child,
          );
        },
      );

  static Rect? _foldOf(BuildContext context) {
    for (final feature in MediaQuery.displayFeaturesOf(context)) {
      final isFold = feature.type == DisplayFeatureType.fold || feature.type == DisplayFeatureType.hinge;
      // A gap between two screens is there in every position.
      if (isFold && (feature.state == DisplayFeatureState.postureHalfOpened || feature.bounds.shortestSide > 0)) return feature.bounds;
    }
    return null;
  }

  @override
  bool updateShouldNotify(WindowShape old) => old.size != size || old.hasColumns != hasColumns || old.fold != fold;
}

extension WindowOf on BuildContext {
  WindowShape? get _shape => dependOnInheritedWidgetOfExactType<WindowShape>();
  bool get isWide => _shape?.size == WindowSize.wide;
  bool get isCover => _shape?.size == WindowSize.cover;
  bool get hasColumns => _shape?.hasColumns ?? false;

  /// Stands like a laptop: the upper half is for looking, the lower half for touching.
  Rect? get lyingFold {
    final fold = _shape?.fold;
    return fold != null && fold.width > fold.height ? fold : null;
  }

  /// Held like a book.
  Rect? get standingFold {
    final fold = _shape?.fold;
    return fold != null && fold.height > fold.width ? fold : null;
  }
}

/// Sheets and questions open on the lower or right half of a half-open phone, where the hands are.
const Offset handSide = Offset(100000, 100000);

/// A part of the window. Everything inside that measures the screen gets this part's width.
class Room extends StatelessWidget {
  const Room({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, box) => MediaQuery(data: MediaQuery.of(context).copyWith(size: Size(box.maxWidth, MediaQuery.sizeOf(context).height)), child: child),
      );
}

/// Two columns of a wide window. A book-like fold always lies between them.
class TwoPanes extends StatelessWidget {
  const TwoPanes({super.key, required this.start, required this.end, this.endWidth = 380, this.startWidth});

  final Widget start;
  final Widget end;

  /// The width of the second column, or of the first if [startWidth] is given. The other one takes the rest.
  final double endWidth;
  final double? startWidth;

  static const double _mostOfTheWidth = .5;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, box) {
          final fold = context.standingFold;
          final most = box.maxWidth * _mostOfTheWidth;
          final double first;
          final double gap;
          if (fold != null && fold.left > 0 && fold.right < box.maxWidth) {
            (first, gap) = (fold.left, fold.width);
          } else {
            (first, gap) = (startWidth == null ? box.maxWidth - min(endWidth, most) : min(startWidth!, most), 0);
          }
          return Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SizedBox(width: first, child: Room(child: start)),
              SizedBox(width: gap),
              Expanded(child: Room(child: end)),
            ],
          );
        },
      );
}

/// Mice and trackpads can drag lists too, as on a desktop window or in Android XR.
class EveryPointerScrolls extends MaterialScrollBehavior {
  const EveryPointerScrolls();

  @override
  Set<PointerDeviceKind> get dragDevices => {...super.dragDevices, PointerDeviceKind.mouse};
}
