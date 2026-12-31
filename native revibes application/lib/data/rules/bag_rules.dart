import '../../core/utils/format.dart';
import '../models/bag_line.dart';
import '../models/coupon.dart';
import '../models/product.dart';

/// Adds a line. The same piece in the same size grows instead of appearing twice; the newest comes first.
List<BagLine> addToBag(List<BagLine> bag, BagLine line) {
  final known = bag
      .where((other) => other.productId == line.productId && (line.isMultiSize && other.isMultiSize || other.selectedSize == line.selectedSize))
      .firstOrNull;
  if (known == null) return [line, ...bag];
  final grown = line.isMultiSize && known.isMultiSize
      ? known.withSizes({
          ...known.sizeBreakdown,
          for (final MapEntry(:key, :value) in line.sizeBreakdown.entries) key: (known.sizeBreakdown[key] ?? 0) + value,
        })
      : known.copyWith(qty: known.qty + line.qty);
  return [grown, ...bag.where((other) => !identical(other, known))];
}

/// Saved lines first, then what was added before signing in.
List<BagLine> mergeBags(List<BagLine> saved, List<BagLine> added) {
  final keys = {for (final line in saved) line.key};
  return [...saved, ...added.where((line) => !keys.contains(line.key))];
}

String? _whyUnavailable(BagLine line, Product product) {
  if (!product.isListed) return 'This piece is not on sale at the moment.';
  if (product.isSoldOut) return 'This piece is out of stock.';
  final wanted = [for (final MapEntry(:key, :value) in line.wanted.entries) if (value > 0) key];
  if (wanted.any((size) => product.unitsOf(size) > 0)) return null;
  return 'Size ${wanted.join(', ')} is out of stock. Choose another size.';
}

/// Today's price, less the coupon chosen on the product page if it still works. The server charges the same.
double _priceToday(BagLine line, Product product, List<Coupon> coupons) {
  final listed = product.pricing.value;
  final code = line.appliedCoupon?.toUpperCase();
  if (code == null) return listed;
  // Without the list of coupons the discount can't be checked, so the price stays as it was.
  if (coupons.isEmpty) return line.price < listed ? line.price : listed;
  final coupon = coupons.where((other) => other.code == code).firstOrNull;
  if (coupon == null || !coupon.fits(product)) return listed;
  final reduced = listed - coupon.discountOn(listed);
  return reduced < 0 ? 0 : reduced;
}

/// Compares the bag with the catalogue. An empty catalogue means it isn't loaded yet, so nothing is judged.
List<BagLine> checkBag(List<BagLine> bag, List<Product> products, List<Coupon> coupons) {
  if (products.isEmpty) return bag;
  final byId = {for (final product in products) product.id: product};
  return [
    for (final line in bag)
      if (byId[line.productId] case final product?)
        line.copyWith(price: _priceToday(line, product, coupons), unavailable: () => _whyUnavailable(line, product)),
  ];
}

/// Why this order can't be paid for right now, checked against the catalogue as it is this second.
String? findCheckoutProblem(List<BagLine> lines, List<Product> products, List<Coupon> coupons) {
  if (products.isEmpty) return null;
  final checked = {for (final line in checkBag(lines, products, coupons)) line.key: line};
  final byId = {for (final product in products) product.id: product};
  for (final line in lines) {
    final now = checked[line.key];
    if (now == null) return '${line.name} is no longer sold. Nothing was charged.';
    if (now.unavailable != null) return '${line.name}: ${now.unavailable} Nothing was charged.';
    if (now.price != line.price) return 'The price of ${line.name} is now ${formatMoney(now.price)}. Please check your bag before paying.';
    for (final MapEntry(key: size, value: units) in line.wanted.entries) {
      final left = byId[line.productId]!.unitsOf(size);
      if (units > left) return 'Only $left of ${line.name} are left in size $size. Nothing was charged.';
    }
  }
  return null;
}

/// What is left to buy of a line when less is in stock than was wanted.
class StockCut {
  const StockCut({required this.line, required this.available, required this.reason});

  final BagLine line;

  /// The part that can still be bought; null when nothing is left.
  final BagLine? available;
  final String reason;
}

/// Lines that want more than there is. Empty when everything can be ordered as it is.
List<StockCut> findStockCuts(List<BagLine> lines, List<Product> products) {
  final byId = {for (final product in products) product.id: product};
  return [
    for (final line in lines)
      ?_cut(line, byId[line.productId]),
  ];
}

StockCut? _cut(BagLine line, Product? product) {
  if (product == null) return StockCut(line: line, available: null, reason: 'This piece is no longer sold.');
  final notes = <String>[];
  final left = <String, int>{};
  for (final MapEntry(key: size, value: units) in line.wanted.entries) {
    final stock = product.unitsOf(size);
    if (stock > 0) left[size] = units < stock ? units : stock;
    if (units > stock) notes.add(stock == 0 ? 'Size $size is out of stock.' : 'Size $size: you wanted $units, only $stock left.');
  }
  if (notes.isEmpty) return null;
  final BagLine? available = left.isEmpty ? null : (line.isMultiSize ? line.withSizes(left) : line.copyWith(qty: left.values.first));
  return StockCut(line: line, available: available, reason: notes.join(' '));
}

class BagTotals {
  const BagTotals({required this.subtotal, required this.discount, required this.cashback});

  /// A coupon for one brand or type only counts the pieces it is for.
  factory BagTotals.of(List<BagLine> lines, Coupon? coupon, List<Product> products) {
    final subtotal = lines.fold(0.0, (sum, line) => sum + line.total);
    if (coupon == null) return BagTotals(subtotal: subtotal, discount: 0, cashback: 0);
    if (coupon.kind == CouponKind.wallet) return BagTotals(subtotal: subtotal, discount: 0, cashback: coupon.discount);
    final byId = {for (final product in products) product.id: product};
    final counted = coupon.isTargeted
        ? lines.where((line) => byId[line.productId] != null && coupon.fits(byId[line.productId]!)).fold(0.0, (sum, line) => sum + line.total)
        : subtotal;
    return BagTotals(subtotal: subtotal, discount: coupon.discountOn(counted), cashback: 0);
  }

  final double subtotal;
  final double discount;
  final double cashback;

  double get total => subtotal > discount ? subtotal - discount : 0;
}

/// Finds a typed code, or says why it can't be used for these pieces.
({Coupon? coupon, String? problem}) findCoupon(String code, List<Coupon> coupons, List<BagLine> lines, List<Product> products) {
  final coupon = coupons.where((other) => other.code == code.trim().toUpperCase()).firstOrNull;
  if (coupon == null) return (coupon: null, problem: 'This coupon code is not valid.');
  if (!coupon.isActive) return (coupon: null, problem: 'This coupon is not active right now.');
  if (coupon.isExpired()) return (coupon: null, problem: 'This coupon has expired.');
  if (coupon.isUsedUp) return (coupon: null, problem: 'This coupon has been used up.');
  final ids = {for (final line in lines) line.productId};
  if (coupon.isTargeted && !products.any((product) => ids.contains(product.id) && coupon.fits(product))) {
    final target = [coupon.brand, coupon.productType].where((part) => part.isNotEmpty).join(' ');
    return (coupon: null, problem: 'This coupon only works on $target pieces in your bag.');
  }
  return (coupon: coupon, problem: null);
}
