import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../core/utils/format.dart';
import '../../data/models/coupon.dart';
import '../../data/repositories/catalog.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/session.dart';
import '../home/shell.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/page_frame.dart';
import 'wallet_forms.dart';

class CouponsPage extends ConsumerWidget {
  const CouponsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isSignedIn = ref.watch(sessionProvider.select((session) => session != null));
    final coupons = ref.watch(catalogProvider.select((catalog) => catalog.coupons)).where((coupon) => coupon.isValid()).toList();
    return PageFrame(
      tab: ShopTab.account,
      title: 'Wallet and coupons',
      child: NarrowList(
        onRefresh: () => Future.wait([ref.read(customerProvider.notifier).refresh(), ref.read(catalogProvider.notifier).refresh()]),
        children: [
          if (isSignedIn) ...[const _Wallet(), const SizedBox(height: 14), const InfoCard(child: AddMoney()), const SizedBox(height: 14), const InfoCard(child: GiftCardForm()), const SizedBox(height: 24)],
          Text('Coupons', style: context.texts.titleLarge),
          const SizedBox(height: 12),
          if (coupons.isEmpty)
            Text('There are no coupons right now. We send a notification when there is one.', style: context.texts.bodyMedium?.copyWith(color: context.brand.muted))
          else
            for (final coupon in coupons) Padding(padding: const EdgeInsets.only(bottom: 10), child: _CouponCard(coupon)),
        ],
      ),
    );
  }
}

class _Wallet extends ConsumerWidget {
  const _Wallet();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final balance = ref.watch(customerProvider.select((account) => account.wallet));
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(20), gradient: Gold.sheen),
      child: DefaultTextStyle.merge(
        style: const TextStyle(color: Gold.ink),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Row(children: [Icon(Icons.account_balance_wallet_outlined, size: 20, color: Gold.ink), SizedBox(width: 8), Text('ReeVibes wallet')]),
            const SizedBox(height: 10),
            Text(formatMoney(balance), style: context.texts.displaySmall?.copyWith(color: Gold.ink)),
            const SizedBox(height: 6),
            Text('Use it at checkout. Money you add, gift cards and refunds of wallet orders arrive here.', style: context.texts.bodySmall?.copyWith(color: Gold.ink)),
          ],
        ),
      ),
    );
  }
}

class _CouponCard extends StatelessWidget {
  const _CouponCard(this.coupon);

  final Coupon coupon;

  @override
  Widget build(BuildContext context) => InfoCard(
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(coupon.offer, style: context.texts.titleMedium),
                  const SizedBox(height: 2),
                  Text('${coupon.appliesTo}. ${coupon.lastDay}.', style: context.texts.bodySmall),
                  const SizedBox(height: 6),
                  Text(coupon.code, style: context.texts.titleSmall?.copyWith(color: context.brand.accent, letterSpacing: 1.5)),
                ],
              ),
            ),
            LineButton(
              label: 'Copy',
              icon: const Icon(Icons.copy_rounded),
              isCompact: true,
              onPressed: () {
                unawaited(Clipboard.setData(ClipboardData(text: coupon.code)));
                showMessage(context, '${coupon.code} is copied. Paste it in your bag.');
              },
            ),
          ],
        ),
      );
}
