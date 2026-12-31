import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../core/utils/format.dart';
import '../../data/models/product.dart';
import '../../data/models/review.dart';
import '../../data/repositories/catalog.dart';
import '../../data/repositories/orders.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/photo_picker.dart';
import '../../shared/widgets/product_card.dart';
import '../../shared/widgets/product_rail.dart';
import '../../shared/widgets/star_picker.dart';
import '../reviews/review_sheet.dart';
import 'photo_viewer.dart';

/// What buyers say. Someone who bought the piece can rate it here.
class ProductReviews extends ConsumerStatefulWidget {
  const ProductReviews(this.product, {super.key});

  final Product product;

  @override
  ConsumerState<ProductReviews> createState() => _ProductReviewsState();
}

class _ProductReviewsState extends ConsumerState<ProductReviews> {
  static const int _shownFirst = 4;

  bool _showsAll = false;

  @override
  Widget build(BuildContext context) {
    final product = widget.product;
    final catalog = ref.watch(catalogProvider);
    final reviews = catalog.reviewsByProduct[product.id] ?? const <Review>[];
    final rating = catalog.ratingOf(product);
    final purchase = ref.watch(ordersProvider.select((mine) => mine.purchaseOf(product.id)));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SectionHeading(eyebrow: 'From customers', title: 'Ratings and reviews'),
        const SizedBox(height: 14),
        if (rating != null) Padding(padding: const EdgeInsets.only(bottom: 14), child: RatingLine(rating)),
        if (purchase != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: InfoCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(purchase.review == null ? 'You bought this. How is it?' : 'Your rating', style: context.texts.titleSmall),
                  const SizedBox(height: 4),
                  StarPicker(value: purchase.review?.rating ?? 0, onChanged: (stars) => showReview(context, purchase, stars: stars)),
                ],
              ),
            ),
          ),
        if (reviews.isEmpty)
          InfoCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('No reviews yet', style: context.texts.titleMedium),
                const SizedBox(height: 4),
                Text('Customers can rate a piece from their orders after it arrives.', style: context.texts.bodySmall),
              ],
            ),
          ),
        for (final review in _showsAll ? reviews : reviews.take(_shownFirst)) Padding(padding: const EdgeInsets.only(bottom: 12), child: _ReviewCard(review)),
        if (reviews.length > _shownFirst)
          TextLink(label: _showsAll ? 'Show fewer' : 'Show all ${reviews.length} reviews', onPressed: () => setState(() => _showsAll = !_showsAll)),
      ],
    );
  }
}

class _ReviewCard extends StatelessWidget {
  const _ReviewCard(this.review);

  final Review review;

  @override
  Widget build(BuildContext context) => InfoCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(child: Text(review.userName, style: context.texts.titleSmall)),
                Text(formatDay(review.date), style: context.texts.bodySmall),
              ],
            ),
            const SizedBox(height: 4),
            Row(
              children: [
                Stars(review.rating.round(), size: 16),
                const SizedBox(width: 10),
                Icon(Icons.verified_outlined, size: 14, color: context.brand.success),
                const SizedBox(width: 4),
                Text('Verified buyer', style: context.texts.labelSmall?.copyWith(color: context.brand.success)),
              ],
            ),
            if (review.comment.isNotEmpty) ...[const SizedBox(height: 10), Text(review.comment, style: context.texts.bodyMedium)],
            if (review.photos.isNotEmpty) ...[
              const SizedBox(height: 12),
              Wrap(
                spacing: 10,
                children: [
                  for (final (index, photo) in review.photos.indexed)
                    ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: SizedBox.square(dimension: 68, child: CustomerPhoto(photo, label: 'Photo ${index + 1} from ${review.userName}', onTap: () => openPhotos(context, review.photos, start: index, name: 'Review'))),
                    ),
                ],
              ),
            ],
          ],
        ),
      );
}
