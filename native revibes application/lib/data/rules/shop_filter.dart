import '../../core/utils/format.dart';
import '../models/collection.dart';
import '../models/product.dart';
import 'product_groups.dart';
import 'slug.dart';

enum SortBy {
  featured('Featured'),
  priceLow('Price: low to high'),
  priceHigh('Price: high to low'),
  discount('Biggest discount');

  const SortBy(this.label);
  final String label;
}

enum ShopTag {
  newest('New Arrivals', 'Just in'),
  trending('Trending', 'Popular now'),
  bestsellers('Best sellers', 'Bought the most');

  const ShopTag(this.title, this.eyebrow);
  final String title;
  final String eyebrow;

  static ShopTag? of(String? text) => switch ((text ?? '').trim().toLowerCase()) {
        'new' || 'new arrivals' || 'new-arrivals' => newest,
        'trending' => trending,
        'bestsellers' || 'best sellers' || 'bestseller' => bestsellers,
        _ => null,
      };
}

/// What a shopper asked to see. Empty means everything.
class ShopFilter {
  const ShopFilter({this.gender, this.category, this.tag, this.brand, this.collection, this.query = '', this.sizes = const {}, this.colors = const {}, this.minPrice, this.maxPrice, this.inStockOnly = false, this.sort = SortBy.featured});

  /// The website keeps the same choices in its address.
  factory ShopFilter.fromSearch(Map<String, String> search) {
    final gender = switch ((search['gender'] ?? '').toLowerCase()) { 'women' => 'Women', 'men' => 'Men', 'unisex' => 'Unisex', _ => null };
    String? given(String key) => (search[key] ?? '').isEmpty || search[key] == 'All' ? null : search[key];
    return ShopFilter(gender: gender, category: given('category')?.replaceAll('-', ' '), tag: ShopTag.of(search['tag']), brand: given('brand'), collection: given('bucketId'), query: search['q'] ?? '');
  }

  final String? gender;
  final String? category;
  final ShopTag? tag;
  final String? brand;

  /// Id or address name of a collection.
  final String? collection;
  final String query;
  final Set<String> sizes;
  final Set<String> colors;
  final double? minPrice;
  final double? maxPrice;
  final bool inStockOnly;
  final SortBy sort;

  ShopFilter copyWith({
    String? Function()? gender,
    String? Function()? category,
    ShopTag? Function()? tag,
    String? Function()? brand,
    String? Function()? collection,
    String? query,
    Set<String>? sizes,
    Set<String>? colors,
    double? Function()? minPrice,
    double? Function()? maxPrice,
    bool? inStockOnly,
    SortBy? sort,
  }) =>
      ShopFilter(
        gender: gender == null ? this.gender : gender(),
        category: category == null ? this.category : category(),
        tag: tag == null ? this.tag : tag(),
        brand: brand == null ? this.brand : brand(),
        collection: collection == null ? this.collection : collection(),
        query: query ?? this.query,
        sizes: sizes ?? this.sizes,
        colors: colors ?? this.colors,
        minPrice: minPrice == null ? this.minPrice : minPrice(),
        maxPrice: maxPrice == null ? this.maxPrice : maxPrice(),
        inStockOnly: inStockOnly ?? this.inStockOnly,
        sort: sort ?? this.sort,
      );

  /// "₹500 to ₹1,000", or null without a price limit.
  String? get priceText => switch ((minPrice, maxPrice)) {
        (null, null) => null,
        (null, final max?) => 'Up to ${formatMoney(max)}',
        (final min?, null) => 'From ${formatMoney(min)}',
        (final min?, final max?) => '${formatMoney(min)} to ${formatMoney(max)}',
      };

  /// How many choices of the filter sheet are on.
  int get sheetCount => (sizes.isEmpty ? 0 : 1) + (colors.isEmpty ? 0 : 1) + (minPrice == null && maxPrice == null ? 0 : 1) + (inStockOnly ? 1 : 0) + (sort == SortBy.featured ? 0 : 1);
}

/// One thing understood from typed words, shown so that it can be taken away again.
enum WishPart { gender, categories, size, color, price, discount, tag }

/// What can be read out of words like "men's shirts under 1500".
class SpokenWish {
  const SpokenWish({this.gender, this.categories = const {}, this.size, this.maxPrice, this.minDiscount, this.color, this.tag, this.words = const []});

  factory SpokenWish.read(String text) {
    var rest = ' ${text.toLowerCase().replaceAll(RegExp("['’]s\\b"), '')} ';
    String? take(RegExp pattern, [int group = 0]) {
      final match = pattern.firstMatch(rest);
      if (match == null) return null;
      rest = rest.replaceRange(match.start, match.end, ' ');
      return match.group(group);
    }

    final price = take(RegExp(r'\b(?:under|below|less than|max|budget)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*)'), 1) ?? take(RegExp(r'(?:rs\.?|inr|₹)\s*(\d[\d,]*)'), 1);
    final discount = take(RegExp(r'\b(\d+)\s*%\s*(?:off|discount)?'), 1);
    final isForWomen = take(RegExp(r'\b(women|womens|woman|lady|ladies|girls?|females?)\b')) != null;
    final isForMen = !isForWomen && take(RegExp(r'\b(mens?|man|gentlemen|boys?|males?)\b')) != null;
    final isUnisex = !isForWomen && !isForMen && take(RegExp(r'\bunisex\b')) != null;
    final categories = <String>{};
    for (final (name, words) in _categoryWords) {
      if (take(words) != null) categories.add(name);
    }
    final tag = take(RegExp(r'\b(new|latest|arrivals?)\b')) != null
        ? ShopTag.newest
        : take(RegExp(r'\b(trend|trending|popular|hot)\b')) != null
            ? ShopTag.trending
            : take(RegExp(r'\b(best ?sellers?|best selling|best)\b')) != null
                ? ShopTag.bestsellers
                : null;
    if (tag == ShopTag.newest) take(RegExp(r'\barrivals?\b'));
    final color = take(RegExp('\\b(${colors.join('|')}|gray|noir)\\b'));
    final size = take(RegExp(r'\b(xs|s|m|l|xl|2xl|3xl|4xl|xxl|xxxl|xxxxl)\b'));
    rest = rest.replaceAll(_filler, ' ');
    return SpokenWish(
      gender: isForWomen ? 'Women' : isForMen ? 'Men' : isUnisex ? 'Unisex' : null,
      categories: categories,
      size: size?.toUpperCase(),
      maxPrice: price == null ? null : double.tryParse(price.replaceAll(',', '')),
      minDiscount: discount == null ? null : int.tryParse(discount),
      color: switch (color) { 'gray' => 'grey', 'noir' => 'black', _ => color },
      tag: tag,
      words: rest.split(RegExp(r'\s+')).where((word) => word.isNotEmpty).toList(),
    );
  }

  static const List<String> colors = [
    'black', 'white', 'red', 'blue', 'green', 'pink', 'yellow', 'orange', 'grey', 'purple', 'gold', 'silver', 'brown', 'beige', 'navy', 'khaki', //
    'maroon', 'cream', 'olive', 'peach', 'mustard', 'teal', 'lavender',
  ];

  static final RegExp _filler = RegExp(r'\b(show|me|find|get|please|i|want|search|for|a|an|the|look|display|view|products?|related|to|items?|matching|clothes|with|in|and|sizes?)\b');
  static final List<(String, RegExp)> _categoryWords = [
    ('T-Shirts', RegExp(r'\b(t[- ]?shirts?|tees?)\b')),
    ('Shirts', RegExp(r'\bshirts?\b')),
    ('Hoodies', RegExp(r'\b(hoodies?|sweatshirts?)\b')),
    ('Bottoms', RegExp(r'\b(bottoms?|pants?|trousers?|skirts?)\b')),
    ('Dresses', RegExp(r'\b(dress|dresses|gowns?|couture)\b')),
    ('Tops', RegExp(r'\b(tops?|blouses?)\b')),
  ];

  final String? gender;
  final Set<String> categories;
  final String? size;
  final double? maxPrice;
  final int? minDiscount;
  final String? color;
  final ShopTag? tag;

  /// What is left has to appear in the piece itself.
  final List<String> words;

  /// Each part that was understood, with a short name.
  Map<WishPart, String> get parts => {
        WishPart.gender: ?gender,
        if (categories.isNotEmpty) WishPart.categories: categories.join(', '),
        if (size != null) WishPart.size: 'Size $size',
        if (color != null) WishPart.color: '${color![0].toUpperCase()}${color!.substring(1)}',
        if (maxPrice != null) WishPart.price: 'Under ${formatMoney(maxPrice!)}',
        if (minDiscount != null) WishPart.discount: '$minDiscount% off or more',
        if (tag != null) WishPart.tag: tag!.title,
      };

  /// The same wish in words, without one part. Reading it again gives everything but that part.
  String without(WishPart part) => [
        if (part != WishPart.gender) ?gender?.toLowerCase(),
        if (part != WishPart.color) ?color,
        if (part != WishPart.categories) ...categories.map((name) => name.toLowerCase()),
        if (part != WishPart.size) ?size?.toLowerCase(),
        if (part != WishPart.tag) ?switch (tag) { ShopTag.newest => 'new', ShopTag.trending => 'trending', ShopTag.bestsellers => 'best sellers', null => null },
        if (part != WishPart.discount && minDiscount != null) '$minDiscount% off',
        ...words,
        if (part != WishPart.price && maxPrice != null) 'under ${maxPrice!.round()}',
      ].join(' ');
}

/// New pieces in groups: the newest ones first, then what is left for women, men and everyone.
List<({String title, List<Product> products})> groupNewArrivals(List<Product> newestFirst) {
  const first = 10;
  final rest = newestFirst.skip(first);
  bool isFor(Product product, String gender) => product.gender.toLowerCase() == gender;
  final others = rest.where((product) => !['women', 'men', 'unisex'].contains(product.gender.toLowerCase()));
  return [
    (title: 'Newly added', products: newestFirst.take(first).toList()),
    (title: 'New for women', products: rest.where((product) => isFor(product, 'women')).toList()),
    (title: 'New for men', products: rest.where((product) => isFor(product, 'men')).toList()),
    (title: 'New unisex', products: rest.where((product) => isFor(product, 'unisex')).toList()),
    (title: 'More new pieces', products: others.toList()),
  ].where((group) => group.products.isNotEmpty).toList();
}

String _textOf(Product product) => [product.name, product.house, product.brand, product.category, product.type, product.color, product.material, ...product.tags, ...product.sizes]
    .where((part) => part.isNotEmpty)
    .join(' ')
    .toLowerCase();

Iterable<String> _wordsOf(String text) => text.toLowerCase().split(RegExp('[^a-z0-9]+')).where((word) => word.isNotEmpty);

/// Short words have to stand alone: "s" is not in "shirt". A plural also finds the singular.
bool _mentions(String text, String word) {
  if (word.length <= 2) return _wordsOf(text).contains(word);
  return text.contains(word) || word.length > 3 && word.endsWith('s') && text.contains(word.substring(0, word.length - 1));
}

bool hasColor(Product product, String color) {
  final text = '${product.name} ${product.color}'.toLowerCase();
  return text.contains(color) || color == 'grey' && text.contains('gray') || color == 'black' && text.contains('noir');
}

// ---- typing slips, the same as lib/shop-search.ts on the website ----

const List<String> _knownWords = [
  'tshirt', 'tshirts', 'shirt', 'shirts', 'hoodie', 'hoodies', 'sweatshirt', 'bottoms', 'pants', 'trousers', 'skirt', 'skirts', 'dress', 'dresses', 'gown', //
  'tops', 'blouse', 'jeans', 'women', 'womens', 'ladies', 'girls', 'mens', 'boys', 'unisex', 'under', 'below', 'less', 'than', 'budget', 'discount', 'latest', //
  'arrivals', 'trending', 'popular', 'best', 'seller', 'sellers', 'selling', 'show', 'find', 'please', 'want', 'search', 'look', 'display', 'view', 'product', 'products', //
  'related', 'item', 'items', 'matching', 'clothes', 'with', ...SpokenWish.colors, //
];

int _slipsAllowed(String word) => word.length < 4 ? 0 : (word.length < 8 ? 1 : 2);

/// Typing slips between two words; two swapped letters are one slip.
int countSlips(String one, String other, int limit) {
  if ((one.length - other.length).abs() > limit) return limit + 1;
  var before = const <int>[];
  var last = [for (var index = 0; index <= other.length; index++) index];
  int least(int a, int b) => a < b ? a : b;
  for (var i = 1; i <= one.length; i++) {
    final row = [i];
    for (var j = 1; j <= other.length; j++) {
      var slips = least(least(last[j] + 1, row[j - 1] + 1), last[j - 1] + (one[i - 1] == other[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && one[i - 1] == other[j - 2] && one[i - 2] == other[j - 1]) slips = least(slips, before[j - 2] + 1);
      row.add(slips);
    }
    before = last;
    last = row;
  }
  return last.last;
}

/// Puts typing slips right with words the shop knows. Words it knows already, short ones and numbers stay.
String correctWords(String query, List<Product> products) {
  final known = {..._knownWords, for (final product in products) ..._wordsOf(_textOf(product))};
  final letters = RegExp(r'^[a-z]+$');
  return query.splitMapJoin(RegExp(r'\s+'), onNonMatch: (typed) {
    final word = typed.toLowerCase();
    final limit = _slipsAllowed(word);
    if (limit == 0 || !letters.hasMatch(word) || known.contains(word) || known.any((other) => other.startsWith(word))) return typed;
    var best = typed;
    var fewest = limit + 1;
    for (final other in known) {
      if (other.length < 3 || other[0] != word[0]) continue;
      final slips = countSlips(word, other, limit);
      if (slips < fewest) {
        fewest = slips;
        best = other;
      }
    }
    return best;
  });
}

/// Which parts of the wish a piece answers. Tags like "new" order the list and are not counted.
List<bool> _answersOf(Product product, SpokenWish wish) {
  final text = _textOf(product);
  return [
    if (wish.gender != null) isForGender(product, wish.gender),
    if (wish.categories.isNotEmpty) groupsOf(product).intersection(wish.categories).isNotEmpty,
    if (wish.size != null) product.sizes.contains(wish.size),
    if (wish.color != null) hasColor(product, wish.color!),
    if (wish.maxPrice != null) product.pricing.value <= wish.maxPrice!,
    if (wish.minDiscount != null) product.pricing.percentOff >= wish.minDiscount!,
    for (final word in wish.words) _mentions(text, word),
  ];
}

/// [exact] has everything that was asked for; [near] comes close, the closest first. [corrected] tells the words
/// that were searched when a typing slip was put right.
typedef SearchResult = ({List<Product> exact, List<Product> near, String? corrected});

SearchResult searchProducts(List<Product> products, String query) {
  final read = correctWords(query, products);
  final wish = SpokenWish.read(read);
  bool looksFor(Product product) =>
      groupsOf(product).intersection(wish.categories).isNotEmpty ||
      wish.color != null && hasColor(product, wish.color!) ||
      wish.words.any((word) => word.length > 2 && '${_textOf(product)} ${product.description}'.toLowerCase().contains(word));
  final exact = <Product>[];
  final close = <({Product product, int score})>[];
  for (final product in products) {
    final answers = _answersOf(product, wish);
    if (answers.every((isRight) => isRight)) {
      exact.add(product);
    } else if (looksFor(product)) {
      close.add((product: product, score: answers.where((isRight) => isRight).length));
    }
  }
  return (exact: exact, near: _sorted([for (final entry in close) entry.product], (product) => -close.firstWhere((entry) => identical(entry.product, product)).score), corrected: read.toLowerCase() == query.toLowerCase() ? null : read);
}

/// Letter sizes for tops and dresses, number sizes for trousers and jeans.
({List<String> tops, List<String> bottoms}) sizesIn(List<Product> products) {
  const usual = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
  final numbers = RegExp(r'^\d+$');
  int place(String size) => usual.contains(size.toUpperCase()) ? usual.indexOf(size.toUpperCase()) : usual.length;
  final all = {for (final product in products) ...product.sizes}.toList();
  return (
    tops: all.where((size) => !numbers.hasMatch(size)).toList()..sort((a, b) => place(a) != place(b) ? place(a).compareTo(place(b)) : a.compareTo(b)),
    bottoms: all.where(numbers.hasMatch).toList()..sort((a, b) => int.parse(a).compareTo(int.parse(b))),
  );
}

List<String> colorsIn(List<Product> products) => [
      for (final color in SpokenWish.colors)
        if (products.any((product) => hasColor(product, color))) color,
    ];

/// Pieces that fit, in the order that was asked for. [soldRank] is higher for pieces that sold more.
List<Product> filterProducts(List<Product> listed, ShopFilter filter, {List<Collection> collections = const [], Map<String, int> soldRank = const {}}) {
  final spoken = SpokenWish.read(correctWords(filter.query, listed));
  // Buttons on the page win over typed words.
  final wish = SpokenWish(
    gender: filter.gender ?? spoken.gender,
    categories: filter.category != null ? {groupName(filter.category!)} : spoken.categories,
    size: spoken.size,
    maxPrice: spoken.maxPrice,
    minDiscount: spoken.minDiscount,
    color: spoken.color,
    words: spoken.words,
  );
  final tag = filter.tag ?? spoken.tag;
  final collection = findCollection(collections, filter.collection);
  final brand = filter.brand == null ? null : slugify(filter.brand!);

  bool fits(Product product) {
    final price = product.pricing.value;
    if (filter.collection != null && !(collection?.productIds.contains(product.id) ?? false)) return false;
    if (brand != null && slugify(product.house) != brand && slugify(product.brand) != brand) return false;
    if (tag == ShopTag.bestsellers && product.tag != 'Bestseller' && (soldRank[product.id] ?? 0) == 0) return false;
    if (filter.sizes.isNotEmpty && !filter.sizes.any(product.sizes.contains)) return false;
    if (filter.colors.isNotEmpty && !filter.colors.any((color) => hasColor(product, color))) return false;
    if (filter.minPrice != null && price < filter.minPrice! || filter.maxPrice != null && price > filter.maxPrice!) return false;
    if (filter.inStockOnly && product.isSoldOut) return false;
    return _answersOf(product, wish).every((isRight) => isRight);
  }

  final found = listed.where(fits).toList();
  final byTag = switch (tag) {
    ShopTag.trending || ShopTag.bestsellers => _sorted(found, (product) => -(soldRank[product.id] ?? 0)),
    ShopTag.newest => _sorted(found, (product) => -(product.createdAt?.millisecondsSinceEpoch ?? 0)),
    null => found,
  };
  return switch (filter.sort) {
    SortBy.featured => byTag,
    SortBy.priceLow => _sorted(byTag, (product) => product.pricing.value),
    SortBy.priceHigh => _sorted(byTag, (product) => -product.pricing.value),
    SortBy.discount => _sorted(byTag, (product) => -product.pricing.percentOff),
  };
}

/// Keeps the order of pieces with the same score, which Dart's own sort does not promise.
List<Product> _sorted(List<Product> products, num Function(Product product) scoreOf) {
  final numbered = [for (final (place, product) in products.indexed) (place: place, score: scoreOf(product), product: product)]
    ..sort((a, b) => a.score != b.score ? a.score.compareTo(b.score) : a.place.compareTo(b.place));
  return [for (final entry in numbered) entry.product];
}
