import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';
import '../../features/home/shell.dart';
import '../../features/home/shop_frame.dart';
import 'states.dart';

/// A page that lies on top of a tab: its title, a way back and a note while the phone is offline.
class PageFrame extends StatelessWidget {
  const PageFrame({super.key, required this.title, required this.child, this.actions = const [], this.bottom, this.tab, this.hasBar = false, this.hasRail = true});

  final String title;
  final Widget child;
  final List<Widget> actions;
  final Widget? bottom;

  /// The tab this page belongs to.
  final ShopTab? tab;

  /// Whether phones show the bar with the tabs here.
  final bool hasBar;

  /// Off where nothing should lead away, as in the checkout.
  final bool hasRail;

  @override
  Widget build(BuildContext context) {
    final isPane = ShopFrame.isPane(context);
    return ShopFrame(
      current: tab,
      hasBar: hasBar,
      hasRail: hasRail,
      appBar: AppBar(title: Text(title), actions: actions, automaticallyImplyLeading: !isPane),
      bottom: bottom,
      body: Column(children: [Expanded(child: child), if (!isPane) const OfflineBar()]),
    );
  }
}

/// One column that never gets too wide to read on tablets.
class NarrowList extends StatelessWidget {
  const NarrowList({super.key, required this.children, this.onRefresh, this.controller});

  static const double _widest = 640;

  final List<Widget> children;
  final Future<void> Function()? onRefresh;
  final ScrollController? controller;

  @override
  Widget build(BuildContext context) {
    final side = ((MediaQuery.sizeOf(context).width - _widest) / 2).clamp(pageMargin, double.infinity);
    final list = ListView(
      controller: controller,
      physics: const AlwaysScrollableScrollPhysics(),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: EdgeInsets.fromLTRB(side, 12, side, 32),
      children: children,
    );
    return onRefresh == null ? list : RefreshIndicator(onRefresh: onRefresh!, child: list);
  }
}
