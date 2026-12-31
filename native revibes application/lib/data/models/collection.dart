import '../../core/utils/json.dart';
import '../rules/slug.dart';
import 'product.dart';

/// A group of pieces the admin put together ("bucket" in the database).
class Collection {
  const Collection({required this.id, required this.name, required this.productIds, this.starProductId = '', this.thumbnail = '', this.isHidden = false});

  factory Collection.fromRow(Json row) => Collection(
        id: Read.text(row['id']),
        name: Read.text(row['name'], 'Collection'),
        productIds: [for (final id in Read.text(row['product_ids']).split(',')) if (id.trim().isNotEmpty) id.trim()],
        starProductId: Read.text(row['star_product_id']),
        thumbnail: Read.text(row['thumbnail']),
        isHidden: Read.flag(row['hidden']),
      );

  final String id;
  final String name;
  final List<String> productIds;
  final String starProductId;
  final String thumbnail;
  final bool isHidden;

  /// Its name in web addresses, or its id when another collection has the same name.
  String slugAmong(List<Collection> all) {
    final slug = slugify(name);
    final isShared = all.any((other) => other.id != id && slugify(other.name) == slug);
    return slug.isEmpty || isShared ? id : slug;
  }

  String coverFrom(List<Product> products) {
    if (thumbnail.isNotEmpty) return thumbnail;
    final star = products.where((product) => product.id == starProductId).firstOrNull ??
        products.where((product) => productIds.contains(product.id)).firstOrNull;
    return star?.image ?? '';
  }
}

Collection? findCollection(List<Collection> all, String? idOrSlug) {
  if (idOrSlug == null || idOrSlug.isEmpty) return null;
  return all.where((entry) => entry.id == idOrSlug).firstOrNull ??
      all.where((entry) => entry.slugAmong(all) == idOrSlug).firstOrNull ??
      all.where((entry) => entry.name == idOrSlug).firstOrNull;
}

/// Products in the order an admin listed them; ones that were deleted or hidden drop out.
List<Product> pickProducts(List<Product> products, Iterable<String> ids) {
  final byId = {for (final product in products) product.id: product};
  return [for (final id in ids) ?byId[id]];
}
