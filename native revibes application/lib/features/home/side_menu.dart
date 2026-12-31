import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../data/repositories/catalog.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/preferences.dart';
import '../../data/repositories/session.dart';
import '../../data/rules/product_groups.dart';
import '../../shared/widgets/buttons.dart';

/// Side panel: shopping first, then the shopper's own pages.
class SideMenu extends ConsumerWidget {
  const SideMenu({super.key});

  static const List<({String label, String page})> _shop = [
    (label: 'All fashion', page: '/browse'),
    (label: 'New arrivals', page: '/browse?tag=New'),
    (label: 'Trending', page: '/browse?tag=Trending'),
    (label: 'Collections', page: '/collections'),
  ];
  static const List<({String label, IconData icon, String page})> _account = [
    (label: 'Profile', icon: Icons.person_outline_rounded, page: '/profile'),
    (label: 'My orders', icon: Icons.inventory_2_outlined, page: '/orders'),
    (label: 'Wishlist', icon: Icons.favorite_border_rounded, page: '/wishlist'),
    (label: 'Wallet and coupons', icon: Icons.account_balance_wallet_outlined, page: '/coupons'),
    (label: 'Addresses', icon: Icons.location_on_outlined, page: '/addresses'),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(sessionProvider);
    final name = ref.watch(customerProvider.select((account) => account.profile.firstName));
    final isDark = ref.watch(themeProvider) == ThemeMode.dark;
    final groups = listGroups(ref.watch(catalogProvider).listed);
    void open(String page) {
      Scaffold.of(context).closeEndDrawer();
      context.openPage(page);
    }

    return Drawer(
      backgroundColor: context.brand.background,
      shape: const RoundedRectangleBorder(),
      child: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 8, 8),
              child: Row(
                children: [
                  Image.asset('assets/images/logo.webp', height: 28, semanticLabel: 'ReeVibes'),
                  const Spacer(),
                  RoundButton(icon: Icons.close_rounded, label: 'Close menu', onPressed: () => Scaffold.of(context).closeEndDrawer()),
                ],
              ),
            ),
            const Divider(),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(8, 10, 8, 20),
                children: [
                  for (final (:label, :page) in _shop)
                    ListTile(
                      title: Text(label, style: context.texts.titleLarge),
                      trailing: Icon(Icons.chevron_right_rounded, color: context.brand.accent),
                      onTap: () => open(page),
                    ),
                  if (groups.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                      child: Wrap(
                        spacing: 8,
                        runSpacing: 4,
                        children: [
                          for (final group in groups)
                            ActionChip(
                              label: Text(group.name),
                              backgroundColor: context.brand.card,
                              side: BorderSide(color: context.brand.ink.withValues(alpha: .14)),
                              shape: const StadiumBorder(),
                              onPressed: () => open('/browse?category=${Uri.encodeQueryComponent(group.name)}'),
                            ),
                        ],
                      ),
                    ),
                  Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14), child: Divider(color: Gold.base.withValues(alpha: .5))),
                  for (final (:label, :icon, :page) in _account)
                    ListTile(leading: Icon(icon, size: 20, color: context.brand.accent), title: Text(label), onTap: () => open(page)),
                  ListTile(
                    leading: Icon(isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined, size: 20, color: context.brand.accent),
                    title: Text(isDark ? 'Light theme' : 'Dark theme'),
                    onTap: ref.read(themeProvider.notifier).toggle,
                  ),
                ],
              ),
            ),
            const Divider(),
            Padding(
              padding: const EdgeInsets.all(16),
              child: session == null
                  ? GoldButton(label: 'Sign in', icon: const Icon(Icons.login_rounded), isWide: true, onPressed: () => open('/login'))
                  : Row(
                      children: [
                        Expanded(child: Text('Signed in as $name', maxLines: 1, overflow: TextOverflow.ellipsis)),
                        TextLink(
                          label: 'Sign out',
                          icon: Icons.logout_rounded,
                          color: context.brand.danger,
                          onPressed: () {
                            Scaffold.of(context).closeEndDrawer();
                            ref.read(sessionProvider.notifier).signOut();
                          },
                        ),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
