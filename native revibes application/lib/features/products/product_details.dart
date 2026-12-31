import 'package:flutter/material.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../core/utils/format.dart';
import '../../data/models/coupon.dart';
import '../../data/models/product.dart';
import '../../data/models/review.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/product_card.dart';
import 'purchase.dart';
import 'size_advisor/parts.dart';

/// Brand, name, description, rating and price.
class ProductHeading extends StatelessWidget {
  const ProductHeading({super.key, required this.product, required this.rating, required this.coupon});

  final Product product;
  final ProductRating? rating;
  final Coupon? coupon;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: InkWell(
                    onTap: () => context.openPage('/browse?brand=${Uri.encodeQueryComponent(product.house)}'),
                    child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Text(product.house.toUpperCase(), style: context.texts.labelMedium?.copyWith(color: context.brand.accent, letterSpacing: 2.2))),
                  ),
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                decoration: BoxDecoration(color: context.brand.surface, borderRadius: BorderRadius.circular(99), border: Border.all(color: context.brand.border)),
                child: Text(product.type, style: context.texts.labelSmall),
              ),
            ],
          ),
          Semantics(header: true, child: Text(product.name, style: context.texts.headlineSmall)),
          if (product.description.isNotEmpty) ...[const SizedBox(height: 10), _Description(product.description)],
          if (rating != null) ...[const SizedBox(height: 12), RatingLine(rating!)],
          const SizedBox(height: 14),
          _Price(product: product, coupon: coupon),
        ],
      );
}

class _Description extends StatefulWidget {
  const _Description(this.text);

  final String text;

  @override
  State<_Description> createState() => _DescriptionState();
}

class _DescriptionState extends State<_Description> {
  static const int _long = 160;
  static const int _shownFirst = 150;

  bool _isOpen = false;

  @override
  Widget build(BuildContext context) {
    final text = widget.text;
    final style = context.texts.bodyMedium?.copyWith(color: context.brand.ink.withValues(alpha: .8));
    if (text.length <= _long) return Text(text, style: style);
    return GestureDetector(
      onTap: () => setState(() => _isOpen = !_isOpen),
      child: AnimatedSize(
        duration: Motion.base,
        alignment: Alignment.topCenter,
        child: Text.rich(TextSpan(
          text: _isOpen ? '$text ' : '${text.substring(0, _shownFirst).trimRight()}... ',
          style: style,
          children: [TextSpan(text: _isOpen ? 'Less' : 'More', style: TextStyle(color: context.brand.accent, fontWeight: FontWeight.w700))],
        )),
      ),
    );
  }
}

class _Price extends StatelessWidget {
  const _Price({required this.product, required this.coupon});

  final Product product;
  final Coupon? coupon;

  @override
  Widget build(BuildContext context) {
    final brand = context.brand;
    final price = priceWith(product, coupon);
    final original = product.pricing.original ?? product.pricing.value;
    final saved = original - price;
    return Wrap(
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: 12,
      runSpacing: 6,
      children: [
        AnimatedSwitcher(
          duration: Motion.base,
          transitionBuilder: (child, shown) => FadeTransition(opacity: shown, child: SlideTransition(position: Tween(begin: const Offset(0, .25), end: Offset.zero).animate(shown), child: child)),
          child: Text(formatMoney(price), key: ValueKey(price), style: context.texts.headlineMedium?.copyWith(color: brand.accent)),
        ),
        if (saved > 0) ...[
          Text(formatMoney(original), style: context.texts.titleMedium?.copyWith(color: brand.muted, fontWeight: FontWeight.w400, decoration: TextDecoration.lineThrough)),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(color: brand.success.withValues(alpha: .1), borderRadius: BorderRadius.circular(99)),
            child: Text('${(saved / original * 100).round()}% off, you save ${formatMoney(saved)}', style: context.texts.labelSmall?.copyWith(color: brand.success)),
          ),
        ],
      ],
    );
  }
}

/// Coupons that work on this piece. One can be used at a time.
class CouponDrawer extends StatefulWidget {
  const CouponDrawer({super.key, required this.coupons, required this.applied, required this.onApply});

  final List<Coupon> coupons;
  final Coupon? applied;
  final ValueChanged<Coupon?> onApply;

  @override
  State<CouponDrawer> createState() => _CouponDrawerState();
}

class _CouponDrawerState extends State<CouponDrawer> {
  bool _isOpen = false;

  @override
  Widget build(BuildContext context) {
    final applied = widget.applied;
    return InfoCard(
      padding: EdgeInsets.zero,
      child: Column(
        children: [
          ListTile(
            onTap: () => setState(() => _isOpen = !_isOpen),
            leading: Icon(Icons.confirmation_number_outlined, color: context.brand.accent),
            title: Text(applied == null ? 'Offers and coupons' : '${applied.code} is applied', style: context.texts.titleSmall),
            subtitle: Text(applied == null ? '${countOf(widget.coupons.length, 'offer')} for this piece' : applied.offer, style: context.texts.bodySmall),
            trailing: AnimatedRotation(turns: _isOpen ? .5 : 0, duration: Motion.base, child: const Icon(Icons.expand_more_rounded)),
          ),
          AnimatedSize(
            duration: Motion.base,
            curve: Motion.enter,
            alignment: Alignment.topCenter,
            child: !_isOpen
                ? const SizedBox(width: double.infinity)
                : Column(
                    children: [
                      for (final coupon in widget.coupons)
                        _CouponRow(coupon: coupon, isApplied: coupon.code == applied?.code, onTap: () => widget.onApply(coupon.code == applied?.code ? null : coupon)),
                      const SizedBox(height: 10),
                    ],
                  ),
          ),
        ],
      ),
    );
  }
}

class _CouponRow extends StatelessWidget {
  const _CouponRow({required this.coupon, required this.isApplied, required this.onTap});

  final Coupon coupon;
  final bool isApplied;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => AnimatedContainer(
        duration: Motion.fast,
        margin: const EdgeInsets.fromLTRB(12, 0, 12, 8),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          color: isApplied ? Gold.base.withValues(alpha: .14) : context.brand.surface,
          border: Border.all(color: isApplied ? Gold.base : Colors.transparent),
        ),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${coupon.code}  ${coupon.offer}', style: context.texts.titleSmall),
                  const SizedBox(height: 3),
                  Text(
                    coupon.kind == CouponKind.wallet
                        ? '${formatMoney(coupon.discount)} goes to your wallet when this piece is delivered. ${coupon.lastDay}.'
                        : '${coupon.appliesTo}. ${coupon.lastDay}.',
                    style: context.texts.bodySmall,
                  ),
                ],
              ),
            ),
            const SizedBox(width: 10),
            isApplied ? GoldButton(label: 'Applied', icon: const Icon(Icons.check_rounded), isCompact: true, onPressed: onTap) : LineButton(label: 'Apply', isCompact: true, onPressed: onTap),
          ],
        ),
      );
}

/// The admin's own tables, such as fabric and care. The first one is open.
class ProductSections extends StatefulWidget {
  const ProductSections(this.sections, {super.key});

  final List<ProductSection> sections;

  @override
  State<ProductSections> createState() => _ProductSectionsState();
}

class _ProductSectionsState extends State<ProductSections> {
  Set<int> _open = {0};

  @override
  Widget build(BuildContext context) => Column(
        children: [
          for (final (index, section) in widget.sections.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: InfoCard(
                padding: EdgeInsets.zero,
                child: Column(
                  children: [
                    ListTile(
                      onTap: () => setState(() => _open = _open.contains(index) ? _open.difference({index}) : {..._open, index}),
                      title: Text(section.title, style: context.texts.titleSmall),
                      trailing: AnimatedRotation(turns: _open.contains(index) ? .5 : 0, duration: Motion.base, child: const Icon(Icons.expand_more_rounded)),
                    ),
                    AnimatedSize(
                      duration: Motion.base,
                      curve: Motion.enter,
                      alignment: Alignment.topCenter,
                      child: _open.contains(index) ? _rows(context, section) : const SizedBox(width: double.infinity),
                    ),
                  ],
                ),
              ),
            ),
        ],
      );

  Widget _rows(BuildContext context, ProductSection section) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (section.subtitle.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 6), child: Text(section.subtitle, style: context.texts.bodySmall?.copyWith(fontStyle: FontStyle.italic))),
            for (final (:label, :value) in section.rows)
              Container(
                padding: const EdgeInsets.symmetric(vertical: 9),
                decoration: BoxDecoration(border: Border(top: BorderSide(color: context.brand.border))),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(flex: 2, child: Text(label, style: context.texts.bodyMedium?.copyWith(color: context.brand.muted))),
                    Expanded(flex: 3, child: Text(value, style: context.texts.bodyMedium)),
                  ],
                ),
              ),
          ],
        ),
      );
}

/// The three promises of the shop. They open the policy behind them.
class TrustCards extends StatelessWidget {
  const TrustCards({super.key});

  static const List<({IconData icon, String text, String page})> _promises = [
    (icon: Icons.verified_user_outlined, text: '100% Authentic', page: '/about'),
    (icon: Icons.replay_rounded, text: '7 Days Return', page: '/returns'),
    (icon: Icons.local_shipping_outlined, text: 'Free Shipping', page: '/shipping'),
  ];

  @override
  Widget build(BuildContext context) => Row(
        children: [
          for (final (index, (:icon, :text, :page)) in _promises.indexed) ...[
            if (index > 0) const SizedBox(width: 10),
            Expanded(
              child: InfoCard(
                padding: EdgeInsets.zero,
                child: InkWell(
                  onTap: () => context.openPage(page),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 4),
                    child: Column(children: [Icon(icon, size: 21, color: context.brand.accent), const SizedBox(height: 6), Text(text, textAlign: TextAlign.center, style: context.texts.labelSmall)]),
                  ),
                ),
              ),
            ),
          ],
        ],
      );
}

class Overview extends StatelessWidget {
  const Overview(this.product, {super.key});

  final Product product;

  /// The text under the title is not repeated further down the page.
  static bool isNeededFor(Product product) => product.details.isNotEmpty && product.details != product.description;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GoldLabel(product.overviewTitle.isEmpty ? 'About this piece' : product.overviewTitle),
          const SizedBox(height: 6),
          Text(product.details, style: context.texts.bodyMedium),
        ],
      );
}
