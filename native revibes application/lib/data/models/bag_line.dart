import '../../core/utils/format.dart';
import '../../core/utils/json.dart';

/// One line of the bag, saved in exactly the shape the website saves it.
class BagLine {
  const BagLine({
    required this.productId,
    required this.name,
    required this.house,
    required this.price,
    required this.image,
    required this.qty,
    required this.selectedSize,
    this.sizeBreakdown = const {},
    this.appliedCoupon,
    this.cashbackAmount,
    this.unavailable,
  });

  static const String defaultSize = 'M';

  static BagLine? fromJson(Json json) {
    final productId = Read.text(json['productId']);
    if (productId.isEmpty) return _fromOldApp(json);
    return BagLine(
      productId: productId,
      name: Read.text(json['name']),
      house: Read.text(json['house']),
      price: Read.number(json['price']),
      image: Read.text(json['image']),
      qty: _atLeastOne(Read.whole(json['qty'])),
      selectedSize: Read.text(json['selectedSize'], defaultSize),
      sizeBreakdown: Read.counts(json['sizeBreakdown']),
      appliedCoupon: Read.textOrNull(json['appliedCoupon']),
      cashbackAmount: json['cashbackAmount'] == null ? null : Read.number(json['cashbackAmount']),
    );
  }

  /// Phone apps up to 2026 saved their lines in another shape.
  static BagLine? _fromOldApp(Json json) {
    final product = Read.map(json['product']);
    final id = Read.text(product['id']);
    if (id.isEmpty) return null;
    return BagLine(
      productId: id,
      name: Read.text(product['name']),
      house: Read.text(product['house']),
      price: Read.number(product['price']),
      image: Read.texts(product['images']).firstOrNull ?? '',
      qty: _atLeastOne(Read.whole(json['quantity'])),
      selectedSize: Read.text(json['selected_size'], defaultSize),
    );
  }

  static List<BagLine> listFrom(Object? saved) => [for (final json in Read.maps(saved)) ?fromJson(json)];

  static int _atLeastOne(int qty) => qty < 1 ? 1 : qty;

  static String labelFor(Map<String, int> breakdown) =>
      'Multi-Size (${[for (final MapEntry(:key, :value) in breakdown.entries) if (value > 0) '$key: $value'].join(', ')})';

  final String productId;
  final String name;
  final String house;
  final double price;
  final String image;
  final int qty;
  final String selectedSize;
  final Map<String, int> sizeBreakdown;

  /// Code of a coupon chosen on the product page. It comes off each unit.
  final String? appliedCoupon;
  final double? cashbackAmount;

  /// Why it can't be bought today; null when it can. Never saved.
  final String? unavailable;

  bool get isMultiSize => sizeBreakdown.isNotEmpty;
  String get key => '$productId|$selectedSize';
  double get total => price * qty;

  /// Units wanted of each size.
  Map<String, int> get wanted => isMultiSize ? sizeBreakdown : {selectedSize: qty};

  BagLine copyWith({double? price, int? qty, String? selectedSize, Map<String, int>? sizeBreakdown, String? Function()? unavailable}) => BagLine(
        productId: productId,
        name: name,
        house: house,
        price: price ?? this.price,
        image: image,
        qty: qty ?? this.qty,
        selectedSize: selectedSize ?? this.selectedSize,
        sizeBreakdown: sizeBreakdown ?? this.sizeBreakdown,
        appliedCoupon: appliedCoupon,
        cashbackAmount: cashbackAmount,
        unavailable: unavailable == null ? this.unavailable : unavailable(),
      );

  /// The same line for these sizes. One size is an ordinary line again.
  BagLine withSizes(Map<String, int> sizes) {
    final kept = {for (final MapEntry(:key, :value) in sizes.entries) if (value > 0) key: value};
    return copyWith(sizeBreakdown: kept, selectedSize: labelFor(kept), qty: kept.values.fold<int>(0, (sum, units) => sum + units));
  }

  Json toJson() => {
        'productId': productId,
        'name': name,
        'house': house,
        'price': formatMoney(price),
        'image': image,
        'qty': qty,
        'selectedSize': selectedSize,
        if (isMultiSize) 'sizeBreakdown': sizeBreakdown,
        'appliedCoupon': ?appliedCoupon,
        'cashbackAmount': ?cashbackAmount,
      };
}
