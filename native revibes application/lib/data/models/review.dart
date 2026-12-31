import '../../core/config/app_config.dart';
import '../../core/utils/json.dart';
import 'product.dart';

/// Photos from customers are saved as a path on our server; older ones as a full address.
String photoAddress(String path) => path.startsWith('/api/') ? '${AppConfig.apiUrl}$path' : path;

List<String> readPhotos(Object? saved) {
  final paths = saved is List ? saved.map((entry) => '$entry') : Read.text(saved).split(',');
  return [for (final path in paths) if (path.trim().isNotEmpty) photoAddress(path.trim())];
}

class Review {
  const Review({required this.id, required this.productId, required this.userName, required this.rating, required this.comment, this.photos = const [], this.date = '', this.isApproved = true});

  static const String columns = 'id,product_id,user_name,rating,comment,images,review_date,status,created_at';

  factory Review.fromRow(Json row) => Review(
        id: Read.text(row['id']),
        productId: Read.text(row['product_id']),
        userName: Read.text(row['user_name'], 'ReeVibes customer'),
        rating: Read.number(row['rating']),
        comment: Read.text(row['comment']),
        photos: readPhotos(row['images']),
        date: Read.text(row['review_date'], Read.text(row['created_at'])),
        isApproved: Read.text(row['status']) != 'Hidden',
      );

  final String id;
  final String productId;
  final String userName;
  final double rating;
  final String comment;
  final List<String> photos;
  final String date;
  final bool isApproved;
}

class ProductRating {
  const ProductRating(this.score, this.count);

  final double score;

  /// Null when the admin set a rating but nobody has reviewed the piece.
  final int? count;
}

/// Combines the admin's starting rating with approved customer reviews; null when there is neither.
ProductRating? rateProduct(Product product, List<Review> reviews) {
  final approved = reviews.where((review) => review.isApproved).toList();
  final sum = approved.fold(0.0, (total, review) => total + review.rating);
  final total = product.customReviewCount + approved.length;
  final count = total == 0 ? null : total;
  if (product.customRating <= 0) return approved.isEmpty ? null : ProductRating(sum / approved.length, count);
  final weight = product.customReviewCount == 0 ? 1 : product.customReviewCount;
  return ProductRating((product.customRating * weight + sum) / (weight + approved.length), count);
}
