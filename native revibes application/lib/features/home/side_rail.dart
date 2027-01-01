import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../data/repositories/customer.dart';
import '../../shared/animations/press_scale.dart';
import 'bottom_bar.dart';
import 'shell.dart';

/// The bottom bar of wide windows: the same five places, at the side, within reach of the left thumb.
class SideRail extends ConsumerWidget {
  const SideRail({super.key, required this.current, this.onChoose});

  static const double width = 84;
  static const double _row = 72;
  static const int _search = 2;

  final ShopTab? current;
  final ValueChanged<ShopTab>? onChoose;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final count = ref.watch(bagCountProvider);
    Widget tab(ShopTab tab) => SizedBox(
          height: _row,
          child: NavigationTab(tab, isOpen: tab == current, count: tab == ShopTab.bag ? count : 0, onTap: () => onChoose == null ? context.go(tab.page) : onChoose!(tab)),
        );
    final row = current == null ? 0 : (current!.index < _search ? current!.index : current!.index + 1);
    return DecoratedBox(
      decoration: BoxDecoration(color: context.brand.background, border: Border(right: BorderSide(color: context.brand.border))),
      child: SafeArea(
        right: false,
        child: SizedBox(
          width: width,
          child: Center(
            child: SingleChildScrollView(
              child: SizedBox(
                height: _row * (ShopTab.values.length + 1),
                child: Stack(
                  children: [
                    AnimatedPositioned(
                      duration: context.isStill ? Duration.zero : const Duration(milliseconds: 380),
                      curve: Curves.easeOutBack,
                      left: 0,
                      top: row * _row + (_row - 32) / 2,
                      child: AnimatedOpacity(
                        opacity: current == null ? 0 : 1,
                        duration: Motion.base,
                        child: Container(width: 3, height: 32, decoration: const BoxDecoration(color: Gold.base, borderRadius: BorderRadius.horizontal(right: Radius.circular(3)))),
                      ),
                    ),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        tab(ShopTab.home),
                        tab(ShopTab.shop),
                        SizedBox(height: _row, child: PressScale(label: 'Search', scale: .88, onTap: () => context.openPage('/search'), child: const Center(child: SearchDisc(size: 52)))),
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
      ),
    );
  }
}
