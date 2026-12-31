import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../data/rules/shop_filter.dart';
import '../../shared/widgets/states.dart';
import '../account/account_tab.dart';
import '../cart/bag_page.dart';
import '../categories/browse_page.dart';
import 'bottom_bar.dart';
import 'home_page.dart';
import 'side_menu.dart';

enum ShopTab {
  home,
  shop,
  bag,
  account;

  static ShopTab of(String? name) => values.asNameMap()[name] ?? home;
  String get page => this == home ? '/' : '/?tab=$name';
}

/// The four tabs. Each keeps its place while another one is open, and is built when it is first visited.
class Shell extends ConsumerStatefulWidget {
  const Shell({super.key, required this.tab});

  final ShopTab tab;

  @override
  ConsumerState<Shell> createState() => _ShellState();
}

class _ShellState extends ConsumerState<Shell> {
  late final Set<ShopTab> _visited = {widget.tab};
  final ScrollController _homeScroll = ScrollController();

  @override
  void didUpdateWidget(Shell old) {
    super.didUpdateWidget(old);
    _visited.add(widget.tab);
  }

  @override
  void dispose() {
    _homeScroll.dispose();
    super.dispose();
  }

  void _choose(ShopTab tab) {
    if (tab != widget.tab) return context.go(tab.page);
    // Tapping the open tab again goes to its top.
    if (tab == ShopTab.home && _homeScroll.hasClients) {
      _homeScroll.animateTo(0, duration: const Duration(milliseconds: 500), curve: Curves.easeOutCubic);
    }
  }

  Widget _pageOf(ShopTab tab) => switch (tab) {
        ShopTab.home => HomePage(scroll: _homeScroll),
        ShopTab.shop => const BrowsePage(start: ShopFilter(), isTab: true),
        ShopTab.bag => const BagPage(),
        ShopTab.account => const AccountTab(),
      };

  @override
  Widget build(BuildContext context) {
    final isHome = widget.tab == ShopTab.home;
    // Back leads to the homepage first; from there it leaves the app.
    return PopScope(
      canPop: isHome,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) context.go('/');
      },
      child: Scaffold(
        endDrawer: isHome ? const SideMenu() : null,
        body: Column(
          children: [
            Expanded(
              child: IndexedStack(
                index: widget.tab.index,
                children: [
                  for (final tab in ShopTab.values)
                    _visited.contains(tab) ? TickerMode(enabled: tab == widget.tab, child: _pageOf(tab)) : const SizedBox.shrink(),
                ],
              ),
            ),
            const OfflineBar(),
          ],
        ),
        bottomNavigationBar: ShopBottomBar(current: widget.tab, onChoose: _choose),
      ),
    );
  }
}
