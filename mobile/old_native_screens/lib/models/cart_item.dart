import 'dart:math';
import 'package:intl/intl.dart';
import 'coupon.dart';
import 'product.dart';

/// One line of the bag. The website keeps its bag in the same place, so [toJson] writes the website's fields
/// ("productId", "price", "qty", ...) and [listFromJson] reads its lines, as well as those of older apps.
class CartItem {
  final String id;
  final Product product;
  int quantity;
  final String selectedSize;

  /// Empty for a piece added on the website, which has no colour choice.
  final String selectedColor;

  /// Code of a coupon chosen on the website's product page. It comes off each unit.
  final String couponCode;

  /// That coupon, once it is known to work. Until then [product] has the price saved with the bag.
  final Coupon? coupon;

  CartItem({
    required this.id,
    required this.product,
    this.quantity = 1,
    required this.selectedSize,
    required this.selectedColor,
    this.couponCode = '',
    this.coupon,
  });

  double get unitPrice {
    final coupon = this.coupon;
    if (coupon == null || !coupon.fits(product)) return product.price;
    return max(0, product.price - coupon.takenOff(product.price));
  }

  double get totalPrice => unitPrice * quantity;

  /// The same product and size, and no other colour.
  bool isSamePiece(CartItem other) =>
      product.id == other.product.id &&
      selectedSize == other.selectedSize &&
      (selectedColor.isEmpty || other.selectedColor.isEmpty || selectedColor == other.selectedColor);

  /// Size and, when there is one, colour.
  String get choice => ['Size: $selectedSize', if (selectedColor.isNotEmpty) 'Color: $selectedColor'].join('  •  ');

  CartItem copyWith({Product? product, int? quantity}) => CartItem(
        id: id,
        product: product ?? this.product,
        quantity: quantity ?? this.quantity,
        selectedSize: selectedSize,
        selectedColor: selectedColor,
        couponCode: couponCode,
        coupon: coupon,
      );

  /// This piece at today's price, less its coupon if that still works.
  CartItem priced(Product today, Coupon? coupon) => CartItem(
        id: id,
        product: today,
        quantity: quantity,
        selectedSize: selectedSize,
        selectedColor: selectedColor,
        couponCode: couponCode,
        coupon: coupon,
      );

  /// Reads a saved bag or the lines of an order.
  static List<CartItem> listFromJson(List<dynamic> lines) =>
      lines.whereType<Map>().expand((line) => _fromLine(Map<String, dynamic>.from(line))).toList();

  /// The website can hold several sizes in one line; here each size is a line of its own.
  static List<CartItem> _fromLine(Map<String, dynamic> json) {
    final nested = json['product'];
    final snapshot = nested is Map ? Map<String, dynamic>.from(nested) : json;
    final productId = (json['productId'] ?? snapshot['id'] ?? '').toString();
    // The line's own price is what is charged, so a discount must not come off it again.
    final product = Product.fromJson({...snapshot, 'id': productId, 'price': json['price'] ?? snapshot['price'], 'discount': 0});
    final size = (json['selectedSize'] ?? json['selected_size'] ?? 'M').toString();
    final breakdown = json['sizeBreakdown'];
    final units = breakdown is Map && breakdown.isNotEmpty
        ? {for (final MapEntry(:key, :value) in breakdown.entries) key.toString(): _count(value)}
        : {size: max(1, _count(json['qty'] ?? json['quantity'] ?? 1))};
    final id = json['id']?.toString() ?? productId;

    return [
      for (final MapEntry(key: size, value: quantity) in units.entries)
        if (quantity > 0)
          CartItem(
            id: '$id${json['id'] != null && units.length == 1 ? '' : '_$size'}',
            product: product,
            quantity: quantity,
            selectedSize: size,
            selectedColor: (json['selectedColor'] ?? json['selected_color'] ?? '').toString(),
            couponCode: (json['appliedCoupon'] ?? '').toString().trim().toUpperCase(),
          ),
    ];
  }

  static int _count(dynamic value) => num.tryParse(value.toString())?.toInt() ?? 0;

  Map<String, dynamic> toJson() => {
        'id': id,
        'productId': product.id,
        'name': product.name,
        'house': product.house,
        'price': '₹${NumberFormat.decimalPattern('en_IN').format(unitPrice)}',
        'image': product.primaryImage,
        'qty': quantity,
        'selectedSize': selectedSize,
        if (selectedColor.isNotEmpty) 'selectedColor': selectedColor,
        if (couponCode.isNotEmpty) 'appliedCoupon': couponCode,
        'product': product.toJson(),
      };
}
