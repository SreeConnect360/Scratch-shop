import '../models/product.dart';

/// Shopper-facing categories. The admin may write the same kind of clothing in different ways.
final List<(String, RegExp)> _groups = [
  ('T-Shirts', RegExp(r'\b(t[- ]?shirts?|tees?)\b', caseSensitive: false)),
  ('Shirts', RegExp(r'\bshirts?\b', caseSensitive: false)),
  ('Hoodies', RegExp(r'\b(hoodies?|sweatshirts?)\b', caseSensitive: false)),
  ('Bottoms', RegExp(r'\b(bottoms?|pants?|cargos?|trousers?|jeans?|joggers?|shorts|skirts?)\b', caseSensitive: false)),
  ('Dresses', RegExp(r'\b(dress|dresses|gowns?|couture)\b', caseSensitive: false)),
  ('Tops', RegExp(r'\b(tops?|blouses?)\b', caseSensitive: false)),
];

/// "Pants", "Cargos" and "Bottoms" are one group. Unknown names stay as written.
String groupName(String category) {
  final text = category.trim();
  for (final (name, words) in _groups) {
    if (words.hasMatch(text)) return name;
  }
  return text.isEmpty ? text : text[0].toUpperCase() + text.substring(1);
}

Set<String> groupsOf(Product product) => {
      for (final name in [product.category, ...product.categories])
        if (name.trim().isNotEmpty) groupName(name),
    };

/// Unisex pieces are for everyone, so they show under both women and men.
bool isForGender(Product product, String? gender) => gender == null || product.gender == gender || product.gender == 'Unisex';

/// Only groups that have something in them, the fullest first.
List<({String name, int count})> listGroups(Iterable<Product> products) {
  final counts = <String, int>{};
  for (final product in products) {
    for (final name in groupsOf(product)) {
      counts[name] = (counts[name] ?? 0) + 1;
    }
  }
  return [for (final MapEntry(:key, :value) in counts.entries) (name: key, count: value)]
    ..sort((a, b) => b.count != a.count ? b.count.compareTo(a.count) : a.name.compareTo(b.name));
}
