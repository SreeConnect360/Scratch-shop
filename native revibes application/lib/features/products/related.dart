import '../../data/models/product.dart';
import '../../data/rules/product_groups.dart';

typedef Suggestions = ({String title, List<Product> products});

const int _rows = 3;
const int _fewest = 4;
const int _most = 8;

/// Three lines of other pieces: the same brand, then similar ones, then more for the same shopper. No piece comes
/// twice. The website does the same in lib/related-products.ts; change both.
List<Suggestions> suggestionsFor(Product? product, List<Product> listed, {int most = _most}) {
  final others = listed.where((other) => other.id != product?.id).toList();
  final sorted = [...others.where((other) => !other.isSoldOut), ...others.where((other) => other.isSoldOut)];
  final share = (sorted.length / _rows).ceil().clamp(_fewest, most);
  final taken = <String>{};
  final rows = <Suggestions>[];

  List<Product> free(bool Function(Product other) fits) => [for (final other in sorted) if (!taken.contains(other.id) && fits(other)) other];
  void add(String title, Iterable<Product> wanted, {bool fills = true}) {
    if (rows.length == _rows) return;
    final chosen = wanted.take(share).toList();
    if (fills) chosen.addAll(free((other) => !chosen.contains(other)).take(share - chosen.length));
    if (chosen.isEmpty) return;
    taken.addAll(chosen.map((entry) => entry.id));
    rows.add((title: title, products: chosen));
  }

  if (product != null) {
    bool isSame(String a, String b) => a.isNotEmpty && a.toLowerCase() == b.toLowerCase();
    bool isForSame(Product other) => isSame(other.gender, product.gender);
    final groups = groupsOf(product);
    add('More from ${product.house}', free((other) => isSame(other.house, product.house)), fills: false);
    final similar = free((other) => groupsOf(other).intersection(groups).isNotEmpty || isSame(other.type, product.type));
    add('You may also like', [...similar.where(isForSame), ...similar.where((other) => !isForSame(other))]);
    final forSame = free(isForSame);
    final whom = product.gender.toLowerCase();
    if (forSame.length >= _fewest && (whom == 'women' || whom == 'men')) add('More for $whom', forSame, fills: false);
  }
  for (final title in product == null ? const ['You may like these instead', 'More to explore', 'Popular pieces'] : const ['More to explore', 'Popular pieces']) {
    add(title, const []);
  }
  return rows;
}
