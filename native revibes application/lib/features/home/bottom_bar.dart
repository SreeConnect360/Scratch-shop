import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../app/window.dart';
import '../../data/repositories/customer.dart';
import '../../shared/animations/press_scale.dart';
import 'shell.dart';

/// Phone navigation. A gold marker glides to the open tab, whose icon fills in and gives a small move.
class ShopBottomBar extends ConsumerWidget {
  const ShopBottomBar({super.key, required this.current, this.onChoose});

  /// Pages that lie on top of a tab light up that tab.
  final ShopTab? current;
  final ValueChanged<ShopTab>? onChoose;

  static const double _height = 62;
  static const double _slim = 48;
  static const double _widest = 480;
  static const int _columns = 5;

  /// Left to right, with the search button in the middle.
  static int _columnOf(ShopTab tab) => tab.index < 2 ? tab.index : tab.index + 1;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final count = ref.watch(bagCountProvider);
    final marked = current == null ? 0 : _columnOf(current!);
    Widget tab(ShopTab tab) => Expanded(
          child: NavigationTab(tab, isOpen: tab == current, count: tab == ShopTab.bag ? count : 0, hasName: !context.isCover, onTap: () => onChoose == null ? context.go(tab.page) : onChoose!(tab)),
        );

    return DecoratedBox(
      decoration: BoxDecoration(color: context.brand.background, border: Border(top: BorderSide(color: context.brand.border))),
      child: SafeArea(
        top: false,
        child: Center(
          heightFactor: 1,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: _widest),
            child: SizedBox(
              height: context.isCover ? _slim : _height,
              child: Stack(
                children: [
                  AnimatedAlign(
                    duration: context.isStill ? Duration.zero : const Duration(milliseconds: 380),
                    curve: Curves.easeOutBack,
                    alignment: Alignment(-1 + 2 * marked / (_columns - 1), -1),
                    child: FractionallySizedBox(
                      widthFactor: 1 / _columns,
                      child: Center(
                        heightFactor: 1,
                        child: AnimatedOpacity(
                          opacity: current == null ? 0 : 1,
                          duration: Motion.base,
                          child: Container(width: 32, height: 3, decoration: const BoxDecoration(color: Gold.base, borderRadius: BorderRadius.vertical(bottom: Radius.circular(3)))),
                        ),
                      ),
                    ),
                  ),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      tab(ShopTab.home),
                      tab(ShopTab.shop),
                      Expanded(
                        child: PressScale(
                          label: 'Search',
                          scale: .88,
                          onTap: () => context.openPage('/search'),
                          child: const Center(child: SearchDisc(size: 44)),
                        ),
                      ),
                      tab(ShopTab.bag),
                      tab(ShopTab.account),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class SearchDisc extends StatelessWidget {
  const SearchDisc({super.key, required this.size});

  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: const BoxDecoration(color: Gold.base, shape: BoxShape.circle),
        child: const Icon(Icons.search_rounded, color: Gold.ink, size: 23),
      );
}

/// One of the four places, in the bar and in the rail.
class NavigationTab extends StatelessWidget {
  const NavigationTab(this.tab, {super.key, required this.isOpen, required this.onTap, this.count = 0, this.hasName = true});

  static const int _mostShown = 99;

  final ShopTab tab;
  final bool isOpen;
  final int count;
  final bool hasName;
  final VoidCallback onTap;

  static (String, IconData, IconData) _looksOf(ShopTab tab) => switch (tab) {
        ShopTab.home => ('Home', Icons.home_outlined, Icons.home_rounded),
        ShopTab.shop => ('Shop', Icons.checkroom_outlined, Icons.checkroom_rounded),
        ShopTab.bag => ('Bag', Icons.shopping_bag_outlined, Icons.shopping_bag_rounded),
        ShopTab.account => ('Account', Icons.person_outline_rounded, Icons.person_rounded),
      };

  @override
  Widget build(BuildContext context) {
    final (label, icon, filled) = _looksOf(tab);
    final badge = count == 0 ? null : '${count > _mostShown ? _mostShown : count}';
    final ink = isOpen ? context.brand.accent : context.brand.muted;
    return Semantics(
      selected: isOpen,
      child: PressScale(
        label: badge == null ? label : '$label, $badge ${badge == '1' ? 'item' : 'items'}',
        scale: .92,
        onTap: onTap,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                AnimatedSwitcher(
                  duration: Motion.base,
                  switchInCurve: Motion.spring,
                  transitionBuilder: (child, shown) => ScaleTransition(scale: Tween(begin: .6, end: 1.0).animate(shown), child: FadeTransition(opacity: shown, child: child)),
                  child: Icon(isOpen ? filled : icon, key: ValueKey(isOpen), color: ink, size: 24),
                ),
                if (badge != null)
                  Positioned(
                    right: -9,
                    top: -5,
                    child: TweenAnimationBuilder<double>(
                      key: ValueKey(badge),
                      tween: Tween(begin: .3, end: 1),
                      duration: Motion.slow,
                      curve: Curves.elasticOut,
                      builder: (_, scale, child) => Transform.scale(scale: scale, child: child),
                      child: Container(
                        constraints: const BoxConstraints(minWidth: 17),
                        height: 17,
                        padding: const EdgeInsets.symmetric(horizontal: 4),
                        alignment: Alignment.center,
                        decoration: BoxDecoration(color: Gold.base, borderRadius: BorderRadius.circular(9)),
                        child: Text(badge, style: context.texts.labelSmall?.copyWith(fontSize: 10, height: 1, color: Gold.ink, fontWeight: FontWeight.w700)),
                      ),
                    ),
                  ),
              ],
            ),
            if (hasName) ...[const SizedBox(height: 3), Text(label, style: context.texts.labelSmall?.copyWith(color: ink, height: 1.1))],
          ],
        ),
      ),
    );
  }
}
