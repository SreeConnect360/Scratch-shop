import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import 'product.dart';

enum CouponKind { percentage, fixed, wallet }

class Coupon {
  const Coupon({
    required this.code,
    required this.discount,
    required this.kind,
    this.expiryDate = 'unlimited',
    this.usageLimit = -1,
    this.usedCount = 0,
    this.isActive = true,
    this.productType = '',
    this.brand = '',
  });

  factory Coupon.fromRow(Json row) => Coupon(
        code: Read.text(row['code']).toUpperCase(),
        discount: Read.number(row['discount']),
        kind: CouponKind.values.asNameMap()[Read.text(row['type'])] ?? CouponKind.percentage,
        expiryDate: Read.text(row['expiry_date'], 'unlimited'),
        // -1 stands for "no limit", and a minus sign is lost when reading loosely.
        usageLimit: row['usage_limit'] is num ? (row['usage_limit'] as num).toInt() : 100,
        usedCount: Read.whole(row['used_count']),
        isActive: Read.flag(row['active'], fallback: true),
        productType: Read.text(row['product_type']),
        brand: Read.text(row['brand']),
      );

  final String code;
  final double discount;
  final CouponKind kind;
  final String expiryDate;
  final int usageLimit;
  final int usedCount;
  final bool isActive;
  final String productType;
  final String brand;

  bool get isTargeted => productType.isNotEmpty || brand.isNotEmpty;
  bool get _hasEnd => expiryDate.isNotEmpty && expiryDate != 'unlimited';

  bool isExpired([DateTime? now]) =>
      _hasEnd && (now ?? DateTime.now()).toUtc().toIso8601String().substring(0, 10).compareTo(expiryDate) > 0;
  bool get isUsedUp => usageLimit > 0 && usedCount >= usageLimit;
  bool isValid([DateTime? now]) => isActive && !isExpired(now) && !isUsedUp;

  /// Without a product type or brand it works on everything; with both, both must match.
  bool fits(Product product, [DateTime? now]) {
    if (!isValid(now)) return false;
    bool isOneOf(String wanted, List<String> names) => wanted.isEmpty || names.any((name) => name.trim().toLowerCase() == wanted.toLowerCase());
    return isOneOf(productType, [product.category, product.type]) && isOneOf(brand, [product.house, product.brand]);
  }

  /// Rupees it takes off an amount. The server does the same sum. Cashback does not lower the price.
  double discountOn(double amount) => switch (kind) {
        CouponKind.percentage => (amount * discount / 100).roundToDouble(),
        CouponKind.fixed => amount < discount ? amount : discount,
        CouponKind.wallet => 0,
      };

  String get offer => switch (kind) {
        CouponKind.percentage => '${formatNumber(discount)}% off',
        CouponKind.fixed => '${formatMoney(discount)} off',
        CouponKind.wallet => '${formatMoney(discount)} back to your wallet',
      };
  String get appliesTo => isTargeted ? 'On ${[brand, productType].where((part) => part.isNotEmpty).join(' ')}' : 'On everything';
  String get lastDay {
    if (!_hasEnd) return 'No end date';
    final day = formatDay(expiryDate);
    return 'Until ${day.isEmpty ? expiryDate : day}';
  }
}
