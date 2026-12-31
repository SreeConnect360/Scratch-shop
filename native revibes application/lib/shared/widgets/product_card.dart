import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../data/models/product.dart';
import '../../data/models/review.dart';
import '../../data/repositories/catalog.dart';
import '../../features/products/quick_add_sheet.dart';
import '../animations/press_scale.dart';
import 'buttons.dart';
import 'photo.dart';
import 'wish_button.dart';

/// Ties a card's photo to the same photo on the product page.
String photoTag(String from, String productId) => '$from-$productId';

/// A piece in a grid or a line: photo, brand, name, rating and price.
class ProductCard extends ConsumerWidget {
  const ProductCard(this.product, {super.key, required this.from, this.warning});

  final Product product;
  final String from;

  /// Such as "Only 3 left".
  final String? warning;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final brand = context.brand;
    final pricing = product.pricing;
    final rating = ref.watch(catalogProvider.select((catalog) => catalog.ratingOf(product)?.score));
    void open() => context.openProduct(product, from: from);

    return DecoratedBox(
      decoration: BoxDecoration(color: brand.card, borderRadius: BorderRadius.circular(14), border: Border.all(color: brand.border)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AspectRatio(
            aspectRatio: 4 / 5,
            child: ClipRRect(
              borderRadius: const BorderRadius.vertical(top: Radius.circular(13)),
              child: Stack(
                fit: StackFit.expand,
                children: [
                  PressScale(
                    onTap: open,
                    label: '${product.name}, ${pricing.text}${pricing.percentOff > 0 ? ', ${pricing.percentOff}% off' : ''}${rating == null ? '' : ', rated ${rating.toStringAsFixed(1)}'}',
                    scale: .985,
                    child: Hero(tag: photoTag(from, product.id), child: Photo(product.image)),
                  ),
                  if (warning != null || product.isSoldOut) Positioned(left: 6, top: 6, child: _Tag(product.isSoldOut ? 'Sold out' : warning!, isWarning: !product.isSoldOut)),
                  Positioned(right: 0, top: 0, child: WishButton(product, isSmall: true)),
                  if (rating != null) Positioned(left: 6, bottom: 6, child: _Rating(rating)),
                  Positioned(
                    right: 0,
                    bottom: 0,
                    child: RoundButton(
                      icon: product.isSoldOut ? Icons.chevron_right_rounded : Icons.shopping_bag_outlined,
                      label: product.isSoldOut ? 'View ${product.name}' : 'Add ${product.name} to bag',
                      size: 34,
                      iconSize: 17,
                      background: Gold.base,
                      ink: Gold.ink,
                      onPressed: product.isSoldOut ? open : () => showQuickAdd(context, product),
                    ),
                  ),
                ],
              ),
            ),
          ),
          Expanded(
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: open,
              child: Padding(padding: const EdgeInsets.fromLTRB(8, 7, 8, 6), child: _Words(product)),
            ),
          ),
        ],
      ),
    );
  }
}

class _Words extends StatelessWidget {
  const _Words(this.product);

  final Product product;

  @override
  Widget build(BuildContext context) {
    final brand = context.brand;
    final pricing = product.pricing;
    return ExcludeSemantics(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(product.house.toUpperCase(), maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.labelSmall?.copyWith(fontSize: 9, letterSpacing: .5, color: brand.muted)),
          Text(product.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.labelMedium?.copyWith(fontWeight: FontWeight.w500)),
          const SizedBox(height: 2),
          // Shrinks a little before it would be cut off.
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text.rich(TextSpan(
              text: pricing.text,
              style: context.texts.labelLarge?.copyWith(color: brand.accent),
              children: [
                if (pricing.originalText != null) ...[
                  const TextSpan(text: ' '),
                  TextSpan(
                    text: pricing.originalText,
                    style: context.texts.labelSmall?.copyWith(fontSize: 10, color: brand.muted, fontWeight: FontWeight.w400, decoration: TextDecoration.lineThrough),
                  ),
                  if (pricing.percentOff > 0)
                    TextSpan(text: '  ↓${pricing.percentOff}%', style: context.texts.labelSmall?.copyWith(fontSize: 11, color: brand.success, fontWeight: FontWeight.w700)),
                ],
              ],
            )),
          ),
        ],
      ),
    );
  }
}

/// On the photo, so the words below stay close together.
class _Rating extends StatelessWidget {
  const _Rating(this.score);

  final double score;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: Container(
          padding: const EdgeInsets.fromLTRB(5, 2, 7, 2),
          decoration: BoxDecoration(color: const Color(0xA6000000), borderRadius: BorderRadius.circular(99)),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.star_rounded, size: 12, color: Gold.soft),
              const SizedBox(width: 2),
              Text(score.toStringAsFixed(1), style: context.texts.labelSmall?.copyWith(fontSize: 10, color: Colors.white, fontWeight: FontWeight.w600)),
            ],
          ),
        ),
      );
}

class _Tag extends StatelessWidget {
  const _Tag(this.text, {this.isWarning = false});

  final String text;
  final bool isWarning;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
        decoration: BoxDecoration(color: isWarning ? const Color(0xE6B45309) : context.brand.background.withValues(alpha: .88), borderRadius: BorderRadius.circular(99)),
        child: Text(text, style: context.texts.labelSmall?.copyWith(fontSize: 9, color: isWarning ? Colors.white : context.brand.ink)),
      );
}

/// Stars with the score beside them.
class RatingLine extends StatelessWidget {
  const RatingLine(this.rating, {super.key});

  final ProductRating rating;

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Stars(rating.score.round()),
          const SizedBox(width: 8),
          Text(rating.score.toStringAsFixed(1), style: context.texts.titleSmall),
          if (rating.count != null) Text('  (${rating.count})', style: context.texts.bodySmall),
        ],
      );
}

class Stars extends StatelessWidget {
  const Stars(this.count, {super.key, this.size = 17});

  static const int most = 5;
  final int count;
  final double size;

  @override
  Widget build(BuildContext context) => Semantics(
        label: '$count out of $most stars',
        excludeSemantics: true,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (var star = 1; star <= most; star++)
              Icon(star <= count ? Icons.star_rounded : Icons.star_outline_rounded, size: size, color: star <= count ? Gold.base : context.brand.ink.withValues(alpha: .25)),
          ],
        ),
      );
}
