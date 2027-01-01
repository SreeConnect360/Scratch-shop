import 'package:flutter/material.dart';

import '../../app/window.dart';
import 'bottom_bar.dart';
import 'shell.dart';
import 'side_rail.dart';

/// A page with the way to the rest of the shop: the bar below it on phones, the rail beside it in wide windows.
/// The page itself stays the same widget when the phone is folded, so it keeps its place and what was typed.
class ShopFrame extends StatelessWidget {
  const ShopFrame({super.key, this.current, this.onChoose, required this.body, this.appBar, this.endDrawer, this.bottom, this.hasBar = true, this.hasRail = true});

  static const String _rail = 'side-rail';

  /// The open tab, or the one this page belongs to.
  final ShopTab? current;
  final ValueChanged<ShopTab>? onChoose;
  final Widget body;
  final PreferredSizeWidget? appBar;
  final Widget? endDrawer;

  /// The page's own buttons. They take the place of the bar on phones.
  final Widget? bottom;
  final bool hasBar;
  final bool hasRail;

  /// Whether a page is shown as a column of another one, which already has the rail.
  static bool isPane(BuildContext context) => context.dependOnInheritedWidgetOfExactType<_Framed>() != null;

  @override
  Widget build(BuildContext context) {
    final shape = context.dependOnInheritedWidgetOfExactType<WindowShape>();
    final pane = isPane(context);
    final isWide = context.isWide;
    final rail = isWide && hasRail && !pane ? SideRail.width + MediaQuery.paddingOf(context).left : 0.0;
    final media = MediaQuery.of(context);
    final page = Scaffold(
      appBar: appBar,
      endDrawer: endDrawer,
      body: body,
      bottomNavigationBar: bottom ?? (hasBar && !isWide && !pane ? ShopBottomBar(current: current, onChoose: onChoose) : null),
    );
    return Material(
      color: Theme.of(context).scaffoldBackgroundColor,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // It rests while one page glides over another.
          if (rail > 0) Hero(tag: _rail, child: Material(type: MaterialType.transparency, child: SideRail(current: current, onChoose: onChoose))),
          Expanded(
            key: const ValueKey('page'),
            child: MediaQuery(
              data: rail == 0 ? media : media.removePadding(removeLeft: true).copyWith(size: Size(media.size.width - rail, media.size.height)),
              child: WindowShape(
                size: shape?.size ?? WindowSize.phone,
                hasColumns: shape?.hasColumns ?? false,
                fold: shape?.fold?.shift(Offset(-rail, 0)),
                child: _Framed(child: page),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Framed extends InheritedWidget {
  const _Framed({required super.child});

  @override
  bool updateShouldNotify(_Framed old) => false;
}
