import '../../data/models/product.dart';

const int _shown = 4;

/// Pieces that share the category, type, gender or brand; others fill the line when there are few.
List<Product> relatedTo(Product? product, List<Product> listed) {
  final others = listed.where((other) => other.id != product?.id);
  if (product == null) return others.take(_shown).toList();
  bool isSame(String a, String b) => a.isNotEmpty && a.toLowerCase() == b.toLowerCase();
  bool isAlike(Product other) =>
      isSame(other.category, product.category) || isSame(other.type, product.type) || isSame(other.gender, product.gender) || isSame(other.house, product.house);
  return [...others.where(isAlike), ...others.where((other) => !isAlike(other))].take(_shown).toList();
}
