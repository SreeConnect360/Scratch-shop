import '../../data/models/bag_line.dart';
import '../../data/models/coupon.dart';
import '../../data/models/product.dart';

/// Few enough left that a shopper should know.
const int lowStock = 5;

/// Size and quantity as chosen on a page, or several sizes at once.
class SizeChoice {
  const SizeChoice({this.size, this.qty = 1, this.several});

  factory SizeChoice.first(Product product) => SizeChoice(size: product.firstAvailableSize);

  final String? size;
  final int qty;

  /// Units of each size while ordering several sizes; null while ordering one.
  final Map<String, int>? several;

  bool get isSeveral => several != null;
  int get units => several?.values.fold<int>(0, (sum, units) => sum + units) ?? qty;

  SizeChoice withSize(String size, Product product) => SizeChoice(size: size, qty: qty.clamp(1, _atLeastOne(product.unitsOf(size))));
  SizeChoice withQty(int qty) => SizeChoice(size: size, qty: qty);
  SizeChoice toggleSeveral() => isSeveral ? SizeChoice(size: size) : SizeChoice(size: size, qty: qty, several: {?size: qty});
  SizeChoice withUnits(String size, int units) => SizeChoice(size: this.size, qty: qty, several: {...?several, size: units});

  static int _atLeastOne(int units) => units < 1 ? 1 : units;

  /// Why nothing can be added yet; null when it can.
  String? get problem {
    if (isSeveral) return units > 0 ? null : 'Choose at least one piece in any size.';
    return size == null ? 'Choose a size first.' : null;
  }
}

/// The price of one piece with the coupon that was chosen on its page. Cashback does not lower it.
double priceWith(Product product, Coupon? coupon) {
  final listed = product.pricing.value;
  final reduced = listed - (coupon?.discountOn(listed) ?? 0);
  return reduced < 0 ? 0 : reduced;
}

BagLine lineOf(Product product, SizeChoice choice, [Coupon? coupon]) {
  final line = BagLine(
    productId: product.id,
    name: product.name,
    house: product.house,
    price: priceWith(product, coupon),
    image: product.image,
    qty: choice.qty,
    selectedSize: choice.size ?? BagLine.defaultSize,
    appliedCoupon: coupon?.code,
    cashbackAmount: coupon?.kind == CouponKind.wallet ? coupon!.discount : null,
  );
  return withChoice(line, choice);
}

/// The same piece in the sizes and numbers chosen now.
BagLine withChoice(BagLine line, SizeChoice choice) {
  final several = choice.several;
  if (several == null) return line.copyWith(selectedSize: choice.size, qty: choice.qty, sizeBreakdown: const {});
  final wanted = [for (final entry in several.entries) if (entry.value > 0) entry];
  // One size out of several is an ordinary line.
  return wanted.length == 1 ? line.copyWith(selectedSize: wanted.first.key, qty: wanted.first.value, sizeBreakdown: const {}) : line.withSizes(several);
}
