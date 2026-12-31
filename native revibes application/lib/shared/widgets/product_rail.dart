import 'package:flutter/material.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../data/models/product.dart';
import 'product_card.dart';

/// Section title with a small line above it and a gold rule under it.
class SectionHeading extends StatelessWidget {
  const SectionHeading({super.key, this.eyebrow = '', required this.title, this.link});

  final String eyebrow;
  final String title;

  /// Page behind "View all".
  final String? link;

  @override
  Widget build(BuildContext context) {
    final brand = context.brand;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (eyebrow.isNotEmpty) Text(eyebrow.toUpperCase(), style: context.texts.labelSmall?.copyWith(color: brand.accent, fontWeight: FontWeight.w400, letterSpacing: 1.4)),
                  Semantics(header: true, child: Text(title, style: context.texts.titleLarge)),
                ],
              ),
            ),
            if (link != null)
              InkWell(
                onTap: () => context.openPage(link!),
                borderRadius: BorderRadius.circular(8),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(10, 12, 0, 6),
                  child: Row(
                    children: [
                      Text('VIEW ALL', semanticsLabel: 'View all: $title', style: context.texts.labelSmall?.copyWith(letterSpacing: .8)),
                      const Icon(Icons.arrow_outward_rounded, size: 15),
                    ],
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 8),
        Container(height: 1, decoration: BoxDecoration(gradient: LinearGradient(colors: [Gold.base.withValues(alpha: .7), Gold.base.withValues(alpha: .15), Colors.transparent]))),
      ],
    );
  }
}

/// Cards in a sideways line. Only the ones in view are built.
class SideLine extends StatelessWidget {
  const SideLine({super.key, required this.count, required this.itemBuilder, this.maxWidth = 210, this.widthShare = .36, this.leading = const []});

  static const double _gap = 10;
  static const double _photoShape = 5 / 4;
  static const double _textHeight = 66;

  final int count;
  final Widget Function(BuildContext context, int index) itemBuilder;
  final double maxWidth;
  final double widthShare;

  /// Wider tiles before the cards, such as collections.
  final List<Widget> leading;

  @override
  Widget build(BuildContext context) {
    final screen = MediaQuery.sizeOf(context).width;
    final width = (screen * widthShare).clamp(110.0, maxWidth);
    final height = width * _photoShape + MediaQuery.textScalerOf(context).scale(_textHeight);
    return SizedBox(
      height: height,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: pageMargin),
        itemCount: leading.length + count,
        separatorBuilder: (_, _) => const SizedBox(width: _gap),
        itemBuilder: (context, index) =>
            index < leading.length ? leading[index] : SizedBox(width: width, child: itemBuilder(context, index - leading.length)),
      ),
    );
  }
}

class ProductRail extends StatelessWidget {
  const ProductRail({super.key, this.eyebrow = '', required this.title, required this.products, required this.from, this.link, this.showsStock = false, this.leading = const []});

  final String eyebrow;
  final String title;
  final List<Product> products;
  final String from;
  final String? link;
  final bool showsStock;
  final List<Widget> leading;

  @override
  Widget build(BuildContext context) => Column(
        children: [
          Padding(padding: const EdgeInsets.symmetric(horizontal: pageMargin), child: SectionHeading(eyebrow: eyebrow, title: title, link: link)),
          const SizedBox(height: 12),
          SideLine(
            count: products.length,
            leading: leading,
            itemBuilder: (_, index) => ProductCard(products[index], from: from, warning: showsStock ? 'Only ${products[index].unitsLeft} left' : null),
          ),
        ],
      );
}
