import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/theme/brand.dart';
import '../../core/utils/format.dart';
import '../../data/models/bag_line.dart';
import '../../data/models/coupon.dart';
import '../../data/models/product.dart';
import '../../data/repositories/catalog.dart';
import '../../data/repositories/customer.dart';
import '../../data/rules/bag_rules.dart';
import '../../shared/animations/reveal.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/page_frame.dart';
import '../../shared/widgets/states.dart';
import '../checkout/checkout_start.dart';
import '../checkout/money_lines.dart';
import '../checkout/steps_bar.dart';
import 'coupon_box.dart';
import 'limited_sheet.dart';
import 'line_card.dart';
import 'line_sheet.dart';

class BagPage extends ConsumerStatefulWidget {
  const BagPage({super.key});

  @override
  ConsumerState<BagPage> createState() => _BagPageState();
}

class _BagPageState extends ConsumerState<BagPage> {
  /// Lines left out of this order. Everything is in at first, also what is added later.
  Set<String> _leftOut = {};
  String? _code;

  CustomerNotifier get _customer => ref.read(customerProvider.notifier);

  List<BagLine> _chosenOf(List<BagLine> bag) => [for (final line in bag) if (line.unavailable == null && !_leftOut.contains(line.key)) line];

  Future<void> _remove(BagLine line) async {
    final isSure = await askToConfirm(context, title: 'Remove from your bag?', text: '${line.name} will be taken out of your bag.', confirm: 'Remove');
    if (!isSure || !mounted) return;
    final index = ref.read(customerProvider).bag.indexWhere((other) => other.key == line.key);
    if (index < 0) return;
    unawaited(HapticFeedback.lightImpact());
    _customer.removeFromBag([line.key]);
    showMessage(context, '${line.name} is out of your bag.', action: 'Undo', onAction: () => _customer.putBack(line, index));
  }

  Future<void> _edit(BagLine line, Product product) async {
    final changed = await showLineSheet(context, line, product);
    if (changed != null) _customer.replaceLine(line.key, changed);
  }

  String? _apply(String code, List<BagLine> chosen) {
    final catalog = ref.read(catalogProvider);
    final (:coupon, :problem) = findCoupon(code, catalog.coupons, chosen, catalog.products);
    if (coupon != null) setState(() => _code = coupon.code);
    return problem;
  }

  /// The coupon as it is now. It drops out when the pieces it was for are gone.
  Coupon? _couponFor(List<BagLine> chosen, Catalog catalog) => _code == null || chosen.isEmpty ? null : findCoupon(_code!, catalog.coupons, chosen, catalog.products).coupon;

  Future<void> _checkOut(List<BagLine> chosen) async {
    final cuts = findStockCuts(chosen, ref.read(catalogProvider).products);
    var lines = chosen;
    if (cuts.isNotEmpty) {
      final cutOf = {for (final cut in cuts) cut.line.key: cut};
      lines = [for (final line in chosen) ?(cutOf.containsKey(line.key) ? cutOf[line.key]!.available : line)];
      final goesOn = await askAboutLimited(context, cuts, isAnythingLeft: lines.isNotEmpty);
      if (!goesOn || !mounted) return;
      for (final cut in cuts) {
        if (cut.available != null) _customer.replaceLine(cut.line.key, cut.available!);
      }
    }
    if (lines.isEmpty) return;
    final coupon = _couponFor(lines, ref.read(catalogProvider));
    await context.push<void>('/checkout', extra: CheckoutStart(lines: lines, coupon: coupon));
  }

  @override
  Widget build(BuildContext context) {
    final bag = ref.watch(bagProvider);
    final catalog = ref.watch(catalogProvider);
    return SafeArea(
      bottom: false,
      child: bag.isEmpty
          ? const EmptyNotice(icon: Icons.shopping_bag_outlined, title: 'Your bag is empty', text: "Pieces you add will wait here until you're ready to check out.")
          : _filled(context, bag, catalog),
    );
  }

  Widget _filled(BuildContext context, List<BagLine> bag, Catalog catalog) {
    final byId = {for (final product in catalog.products) product.id: product};
    final buyable = [for (final line in bag) if (line.unavailable == null) line];
    final chosen = _chosenOf(bag);
    final coupon = _couponFor(chosen, catalog);
    final totals = BagTotals.of(chosen, coupon, catalog.products);
    final isAll = buyable.isNotEmpty && chosen.length == buyable.length;
    return Column(
      children: [
        Expanded(
          child: NarrowList(
            onRefresh: () => Future.wait([_customer.refresh(), ref.read(catalogProvider.notifier).refresh()]),
            children: [
              Semantics(header: true, child: Text('Your bag', style: context.texts.headlineMedium)),
              const StepsBar(0),
              Row(
                children: [
                  Checkbox(
                    value: isAll,
                    activeColor: Gold.base,
                    checkColor: Gold.ink,
                    semanticLabel: 'Order everything',
                    onChanged: buyable.isEmpty ? null : (_) => setState(() => _leftOut = isAll ? {for (final line in buyable) line.key} : {}),
                  ),
                  Expanded(child: Text('${chosen.length} of ${countOf(bag.length, 'piece')} chosen', style: context.texts.bodyMedium)),
                  if (chosen.isNotEmpty)
                    TextLink(
                      label: 'Remove',
                      color: context.brand.danger,
                      onPressed: () async {
                        final isSure = await askToConfirm(context, title: 'Remove ${countOf(chosen.length, 'piece')}?', text: 'They leave your bag here and on the website.', confirm: 'Remove');
                        if (isSure) _customer.removeFromBag([for (final line in chosen) line.key]);
                      },
                    ),
                ],
              ),
              const SizedBox(height: 6),
              for (final (index, line) in bag.indexed)
                Padding(
                  key: ValueKey(line.key),
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Reveal(
                    order: index,
                    child: LineCard(
                      line: line,
                      product: byId[line.productId],
                      isChosen: !_leftOut.contains(line.key),
                      onChoose: (isIn) => setState(() => _leftOut = isIn ? _leftOut.difference({line.key}) : {..._leftOut, line.key}),
                      onQty: (qty) => _customer.replaceLine(line.key, line.copyWith(qty: qty)),
                      onEdit: () => _edit(line, byId[line.productId]!),
                      onRemove: () => _remove(line),
                    ),
                  ),
                ),
              const SizedBox(height: 8),
              InfoCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    CouponBox(coupon: coupon, onApply: (code) => _apply(code, chosen), onRemove: () => setState(() => _code = null)),
                    const SizedBox(height: 14),
                    MoneyLine('Subtotal', formatMoney(totals.subtotal)),
                    if (totals.discount > 0) MoneyLine('Discount', '−${formatMoney(totals.discount)}', isGood: true),
                    if (totals.cashback > 0) MoneyLine('Back to your wallet after delivery', formatMoney(totals.cashback), isGood: true),
                    const MoneyLine('Shipping', 'FREE', isGood: true),
                    const Divider(height: 20),
                    MoneyLine('Total', formatMoney(totals.total), isTotal: true),
                  ],
                ),
              ),
            ],
          ),
        ),
        DecoratedBox(
          decoration: BoxDecoration(color: context.brand.background, border: Border(top: BorderSide(color: context.brand.border))),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(pageMargin, 10, pageMargin, 10),
            child: Row(
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [Text('Total', style: context.texts.bodySmall), Text(formatMoney(totals.total), style: context.texts.titleLarge)],
                ),
                const SizedBox(width: 16),
                Expanded(child: GoldButton(label: 'Check out', icon: const Icon(Icons.lock_outline_rounded), isWide: true, onPressed: chosen.isEmpty ? null : () => _checkOut(chosen))),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
