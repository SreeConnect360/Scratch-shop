import 'dart:math';
import 'package:intl/intl.dart';
import 'product.dart';

/// A store coupon. Same rules as supabase-coupons.ts on the website and OrderPricing.java on the server:
/// change them together, or the server refuses orders whose total is right on this screen.
class Coupon {
  final String code;
  final double discount;

  /// "percentage", "fixed" or "wallet" (cashback, which takes nothing off the price).
  final String type;

  /// Last day it works as yyyy-MM-dd, or "unlimited".
  final String expiryDate;

  /// Zero or less means no limit.
  final int usageLimit;
  final int usedCount;
  final bool isActive;

  /// Category or type the coupon is for. Empty means every product.
  final String productType;

  /// Brand the coupon is for. Empty means every brand.
  final String brand;

  const Coupon({
    required this.code,
    required this.discount,
    required this.type,
    this.expiryDate = 'unlimited',
    this.usageLimit = 0,
    this.usedCount = 0,
    this.isActive = true,
    this.productType = '',
    this.brand = '',
  });

  factory Coupon.fromJson(Map<String, dynamic> json) {
    String text(String key) => json[key]?.toString().trim() ?? '';
    num number(String key) => num.tryParse(text(key)) ?? 0;

    return Coupon(
      code: text('code').toUpperCase(),
      discount: number('discount').toDouble(),
      type: text('type'),
      expiryDate: text('expiryDate'),
      usageLimit: number('usageLimit').toInt(),
      usedCount: number('usedCount').toInt(),
      isActive: json['active'] != false,
      productType: text('productType'),
      brand: text('brand'),
    );
  }

  bool get _hasExpiry => expiryDate.isNotEmpty && expiryDate != 'unlimited';

  /// Why the coupon can't be used today, or null when it works. Days are counted in UTC, as on the server.
  String? get problem {
    if (!isActive) return 'This coupon is currently inactive.';
    final today = DateTime.now().toUtc().toIso8601String().substring(0, 10);
    if (_hasExpiry && today.compareTo(expiryDate) > 0) return 'This coupon has expired.';
    if (usageLimit > 0 && usedCount >= usageLimit) return 'Coupon usage limit has been reached.';
    return null;
  }

  bool fits(Product product) {
    bool same(String one, String other) => one.trim().toLowerCase() == other.trim().toLowerCase();
    return (productType.isEmpty || same(productType, product.category) || same(productType, product.productType)) &&
        (brand.isEmpty || same(brand, product.house));
  }

  /// Rupees the coupon takes off [amount], which must only hold products it [fits].
  double takenOff(double amount) => switch (type) {
        'percentage' => (amount * discount / 100).roundToDouble(),
        'fixed' => min(amount, discount),
        _ => 0,
      };

  /// What the coupon gives, for example "10% off Dresses".
  String get summary {
    final value = NumberFormat.decimalPattern('en_IN').format(discount);
    final target = [brand, productType].where((part) => part.isNotEmpty).join(' ');
    final gift = switch (type) {
      'percentage' => '$value% off',
      'fixed' => '₹$value off',
      _ => '₹$value wallet cashback after delivery',
    };
    if (target.isEmpty) return gift;
    return type == 'wallet' ? '$gift on $target' : '$gift $target';
  }

  String get validity => _hasExpiry ? 'Valid until $expiryDate' : 'No expiry date';
}
