import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../app/window.dart';
import '../../core/utils/format.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/feed.dart';
import '../../data/repositories/orders.dart';
import '../../data/repositories/preferences.dart';
import '../../data/repositories/session.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/page_frame.dart';
import '../info/help_pages.dart';

Future<void> signOut(BuildContext context, WidgetRef ref) async {
  final isSure = await askToConfirm(context, title: 'Sign out?', text: 'Your bag, wishlist and orders stay in your account.', confirm: 'Sign out', cancel: 'Stay');
  if (!isSure) return;
  if (context.mounted) Scaffold.maybeOf(context)?.closeEndDrawer();
  await ref.read(sessionProvider.notifier).signOut();
}

/// The shopper's own pages.
class AccountTab extends ConsumerWidget {
  const AccountTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(sessionProvider);
    final isDark = ref.watch(themeProvider) == ThemeMode.dark;
    final refresh = session == null ? null : () => Future.wait([ref.read(customerProvider.notifier).refresh(), ref.read(ordersProvider.notifier).refresh()]);
    final who = session == null ? const _Welcome() : const _Greeting();
    final mine = _Group([
      const _Entry('Profile', Icons.person_outline_rounded, '/profile'),
      _Entry('My orders', Icons.inventory_2_outlined, '/orders', note: _ordersNote(ref)),
      _Entry('Wishlist', Icons.favorite_border_rounded, '/wishlist', note: _noteOf(ref.watch(customerProvider.select((account) => account.wishlist.length)))),
      _Entry('Wallet and coupons', Icons.account_balance_wallet_outlined, '/coupons', note: formatMoney(ref.watch(customerProvider.select((account) => account.wallet)))),
      _Entry('Addresses', Icons.location_on_outlined, '/addresses', note: _noteOf(ref.watch(customerProvider.select((account) => account.addresses.length)))),
      _Entry('Notifications', Icons.notifications_none_rounded, '/notifications', note: _noteOf(ref.watch(unreadProvider), 'new')),
    ]);
    final rest = [
      _Group([
        ListTile(
          leading: Icon(isDark ? Icons.dark_mode_outlined : Icons.light_mode_outlined, color: context.brand.accent),
          title: const Text('Dark theme'),
          trailing: Switch(value: isDark, activeTrackColor: Gold.base, activeThumbColor: Gold.ink, inactiveThumbColor: context.brand.muted, onChanged: (_) => ref.read(themeProvider.notifier).toggle()),
          onTap: ref.read(themeProvider.notifier).toggle,
        ),
      ]),
      const SizedBox(height: 14),
      _Group([for (final (:label, :page) in helpPages) _Entry(label, null, page)]),
      if (session != null) ...[
        const SizedBox(height: 14),
        Center(child: TextLink(label: 'Sign out', icon: Icons.logout_rounded, color: context.brand.danger, onPressed: () => signOut(context, ref))),
      ],
    ];
    return SafeArea(
      bottom: false,
      child: context.hasColumns
          ? TwoPanes(
              endWidth: double.infinity,
              start: NarrowList(onRefresh: refresh, children: [who, const SizedBox(height: 18), if (session != null) mine]),
              end: NarrowList(children: rest),
            )
          : NarrowList(onRefresh: refresh, children: [who, const SizedBox(height: 18), if (session != null) ...[mine, const SizedBox(height: 14)], ...rest]),
    );
  }

  static String _noteOf(int count, [String word = '']) => count == 0 ? '' : '$count $word'.trim();

  static String _ordersNote(WidgetRef ref) {
    final onTheirWay = ref.watch(ordersProvider.select((mine) => mine.orders.where((order) => order.isOnItsWay).length));
    return _noteOf(onTheirWay, 'on the way');
  }
}

class _Welcome extends StatelessWidget {
  const _Welcome();

  @override
  Widget build(BuildContext context) => InfoCard(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Your account', style: context.texts.headlineSmall),
            const SizedBox(height: 6),
            Text('Sign in to order, follow your parcels and keep the same bag and wishlist here and on the website.', style: context.texts.bodyMedium?.copyWith(color: context.brand.muted)),
            const SizedBox(height: 18),
            GoldButton(label: 'Sign in', isWide: true, onPressed: () => context.openPage('/login')),
            const SizedBox(height: 10),
            LineButton(label: 'Create account', isWide: true, onPressed: () => context.openPage('/register')),
          ],
        ),
      );
}

class _Greeting extends ConsumerWidget {
  const _Greeting();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(customerProvider.select((account) => account.profile));
    final name = profile.firstName.isEmpty ? 'there' : profile.firstName;
    return Row(
      children: [
        CircleAvatar(
          radius: 28,
          backgroundColor: Gold.base.withValues(alpha: .18),
          child: Text(name[0].toUpperCase(), style: context.texts.headlineSmall?.copyWith(color: context.brand.accent)),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Hello, $name', maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.headlineSmall),
              Text(profile.email, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.bodySmall),
            ],
          ),
        ),
      ],
    );
  }
}

class _Group extends StatelessWidget {
  const _Group(this.entries);

  final List<Widget> entries;

  @override
  Widget build(BuildContext context) => InfoCard(
        padding: EdgeInsets.zero,
        child: Column(children: [for (final (index, entry) in entries.indexed) ...[if (index > 0) const Divider(height: 1), entry]]),
      );
}

class _Entry extends StatelessWidget {
  const _Entry(this.label, this.icon, this.page, {this.note = ''});

  final String label;
  final IconData? icon;
  final String page;
  final String note;

  @override
  Widget build(BuildContext context) => ListTile(
        leading: icon == null ? null : Icon(icon, color: context.brand.accent),
        title: Text(label),
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (note.isNotEmpty) Text(note, style: context.texts.bodySmall?.copyWith(color: context.brand.accent)),
            Icon(Icons.chevron_right_rounded, color: context.brand.muted),
          ],
        ),
        onTap: () => context.openPage(page),
      );
}
