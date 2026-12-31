import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import '../rules/slug.dart';

class SizeStock {
  const SizeStock(this.size, this.units);

  final String size;
  final int units;
}

/// A block of the "Product details" part of the page.
class ProductSection {
  const ProductSection({required this.title, this.subtitle = '', this.rows = const []});

  final String title;
  final String subtitle;
  final List<({String label, String value})> rows;
}

/// What a product costs and whether it is really discounted.
class Pricing {
  const Pricing({required this.value, this.original, this.percentOff = 0});

  /// An explicit original price wins over a discount percentage.
  factory Pricing.from({required double price, required double originalPrice, required double discount}) {
    final hasOriginal = originalPrice > 0 && originalPrice != price;
    final value = !hasOriginal && discount > 0 ? (price * (1 - discount / 100)).roundToDouble() : price;
    final candidate = hasOriginal ? originalPrice : price;
    if (candidate <= value) return Pricing(value: value);
    return Pricing(value: value, original: candidate, percentOff: ((candidate - value) / candidate * 100).round());
  }

  final double value;

  /// Struck-through price. Null unless it is higher than the selling price.
  final double? original;
  final int percentOff;

  String get text => formatMoney(value);
  String? get originalText => original == null ? null : formatMoney(original!);
}

class Product {
  Product({
    required this.id,
    required this.name,
    required this.house,
    this.price = 0,
    this.originalPrice = 0,
    this.discount = 0,
    this.brand = '',
    this.slug = '',
    this.images = const [],
    this.category = 'Tops',
    this.categories = const [],
    this.type = '',
    this.gender = 'Women',
    this.tag = '',
    this.tags = const [],
    this.sku = '',
    this.description = '',
    this.overviewTitle = '',
    this.details = '',
    this.material = '',
    this.color = '',
    this.productInfo = '',
    this.sizes = const [],
    this.stockPerSize = const {},
    this.status = 'PUBLISHED',
    this.visibility = 'VISIBLE',
    this.customRating = 0,
    this.customReviewCount = 0,
    this.createdAt,
    this.allowsCash = false,
    this.showsDrop = true,
  });

  /// Only what the shop shows. Admin-only columns are not loaded.
  static const String columns = 'id,slug,name,house,brand,price,original_price,discount,image,images_json,category,categories_list,'
      'gender,tag,tags_json,sku,description,overview_title,details,material,fabric,color,type,product_info,sizes_json,'
      'stock_per_size_json,status,visibility,custom_rating,custom_review_count,created_at,'
      'cod_enabled,show_card_discount,offer_id,offer_price,offer_limit,offer_used';

  factory Product.fromRow(Json row) {
    final name = Read.text(row['name'], 'Untitled Creation');
    final images = Read.texts(row['images_json']);
    final image = Read.text(row['image']);
    final category = Read.text(row['category'], 'Tops');
    final sizes = Read.texts(row['sizes_json']);
    final tags = Read.texts(row['tags_json']);
    final tag = Read.text(row['tag']);
    final categories = Read.texts(row['categories_list']);
    final (:price, :originalPrice, :discount) = _priceToday(row);
    return Product(
      id: Read.text(row['id']),
      slug: slugify(Read.text(row['slug'], name)),
      name: name,
      house: Read.text(row['house'], Read.text(row['brand'], 'ReeVibes')),
      brand: Read.text(row['brand']),
      price: price,
      originalPrice: originalPrice,
      discount: discount,
      images: images.isNotEmpty ? images : [if (image.isNotEmpty) image],
      category: category,
      categories: categories.isNotEmpty ? categories : [category],
      type: Read.text(row['type'], category),
      gender: Read.text(row['gender'], 'Women'),
      tag: tag.isNotEmpty ? tag : (tags.firstOrNull ?? ''),
      tags: tags.isNotEmpty ? tags : [for (final part in tag.split(',')) if (part.trim().isNotEmpty) part.trim()],
      sku: Read.text(row['sku'], 'SKU-${row['id']}'),
      description: Read.text(row['description']),
      overviewTitle: Read.text(row['overview_title']),
      details: Read.text(row['details']),
      material: Read.text(row['material'], Read.text(row['fabric'])),
      color: Read.text(row['color']),
      productInfo: Read.text(row['product_info']),
      sizes: sizes.isNotEmpty ? sizes : const ['S', 'M', 'L'],
      stockPerSize: Read.counts(row['stock_per_size_json']),
      status: Read.text(row['status'], 'PUBLISHED').toUpperCase(),
      visibility: Read.text(row['visibility'], 'VISIBLE').toUpperCase(),
      customRating: Read.number(row['custom_rating']),
      customReviewCount: Read.whole(row['custom_review_count']),
      createdAt: Read.date(row['created_at']),
      allowsCash: row['cod_enabled'] == true,
      showsDrop: row['show_card_discount'] != false,
    );
  }

  /// A quick offer is the price for the first few customers, with the usual price struck through. The server counts them.
  static ({double price, double originalPrice, double discount}) _priceToday(Json row) {
    final stored = (price: Read.number(row['price']), originalPrice: Read.number(row['original_price']), discount: Read.number(row['discount']));
    final usual = Pricing.from(price: stored.price, originalPrice: stored.originalPrice, discount: stored.discount);
    final offer = Read.number(row['offer_price']);
    final isRunning = row['offer_id'] != null && offer > 0 && offer < usual.value && Read.whole(row['offer_used']) < Read.whole(row['offer_limit']);
    return isRunning ? (price: offer, originalPrice: usual.original ?? usual.value, discount: 0) : stored;
  }

  final String id;
  final String slug;
  final String name;
  final String house;
  final String brand;
  final double price;
  final double originalPrice;
  final double discount;
  final List<String> images;
  final String category;
  final List<String> categories;
  final String type;
  final String gender;
  final String tag;
  final List<String> tags;
  final String sku;
  final String description;
  final String overviewTitle;
  final String details;
  final String material;
  final String color;
  final String productInfo;
  final List<String> sizes;
  final Map<String, int> stockPerSize;
  final String status;
  final String visibility;
  final double customRating;
  final int customReviewCount;
  final DateTime? createdAt;

  /// The courier may collect the money. Off unless the admin allows it for this piece.
  final bool allowsCash;

  /// Whether cards show "↓20%" beside the price. The product page always does.
  final bool showsDrop;

  String get image => images.firstOrNull ?? '';

  /// Shoppers can see and buy it; hidden and unpublished pieces are only in the admin.
  bool get isListed => status == 'PUBLISHED' && visibility != 'HIDDEN';

  late final Pricing pricing = Pricing.from(price: price, originalPrice: originalPrice, discount: discount);

  /// Units recorded in the admin for each size. A size nobody has stocked counts as zero, as it does at checkout.
  late final List<SizeStock> sizeStock = [
    for (final size in sizes.isNotEmpty ? sizes : stockPerSize.keys) SizeStock(size, unitsOf(size)),
  ];

  int unitsOf(String size) {
    final units = stockPerSize[size] ?? 0;
    return units < 0 ? 0 : units;
  }

  late final int unitsLeft = sizeStock.fold(0, (sum, stock) => sum + stock.units);
  bool get isSoldOut => unitsLeft == 0;

  /// The first size that can be bought.
  String? get firstAvailableSize => sizeStock.where((stock) => stock.units > 0).firstOrNull?.size;

  late final List<ProductSection> sections = _sectionsWithMaterial(parseProductInfo(productInfo));

  List<ProductSection> _sectionsWithMaterial(List<ProductSection> parsed) {
    if (material.isEmpty) return parsed;
    if (parsed.isEmpty) {
      return [
        ProductSection(title: 'Product details', rows: [(label: 'Material', value: material), (label: 'Product code', value: sku)]),
      ];
    }
    final names = RegExp('material|fabric', caseSensitive: false);
    return [
      for (final section in parsed)
        ProductSection(
          title: section.title,
          subtitle: section.subtitle,
          rows: [for (final row in section.rows) names.hasMatch(row.label) ? (label: row.label, value: material) : row],
        ),
    ];
  }

  /// The product's own id, web address, name or stock code.
  bool matches(String wanted) {
    if (id.toLowerCase() == wanted.trim().toLowerCase()) return true;
    final clean = slugify(wanted);
    return clean.isNotEmpty && (slug == clean || slugify(name) == clean || slugify(sku) == clean);
  }
}

/// Reads the admin's own notation: `*#Title#*`, `**Subtitle**` and `*Label : Value*`, one per line.
List<ProductSection> parseProductInfo(String text) {
  final sections = <({String title, String subtitle, List<({String label, String value})> rows})>[];
  for (final raw in text.split(RegExp(r'\r?\n'))) {
    final line = raw.trim();
    if (line.isEmpty) continue;
    if (line.startsWith('#') || line.startsWith('*#')) {
      final title = line.replaceAll(RegExp('[*#]'), '').trim();
      if (title.isNotEmpty) {
        sections.add((title: title, subtitle: '', rows: []));
        continue;
      }
    }
    if (sections.isEmpty) sections.add((title: 'Product Details', subtitle: '', rows: []));
    final current = sections.last;
    if (line.length > 4 && line.startsWith('**') && line.endsWith('**')) {
      final subtitle = line.substring(2, line.length - 2).trim();
      if (subtitle.isNotEmpty) {
        sections.last = (title: current.title, subtitle: subtitle, rows: current.rows);
        continue;
      }
    }
    final colon = line.indexOf(':');
    if (colon < 0) continue;
    final label = line.substring(0, colon).replaceAll(RegExp(r'^\*+|\*+$'), '').trim();
    final value = line.substring(colon + 1).replaceAll(RegExp(r'\*+$'), '').trim();
    if (label.isNotEmpty && value.isNotEmpty) current.rows.add((label: label, value: value));
  }
  return [
    for (final (:title, :subtitle, :rows) in sections)
      if (rows.isNotEmpty || subtitle.isNotEmpty) ProductSection(title: title, subtitle: subtitle, rows: rows),
  ];
}
