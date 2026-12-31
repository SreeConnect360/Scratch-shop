import '../../data/models/bag_line.dart';
import '../../data/models/coupon.dart';

/// What someone is about to pay for.
class CheckoutStart {
  const CheckoutStart({required this.lines, this.coupon, this.isFromBag = true});

  final List<BagLine> lines;

  /// A coupon for the whole order, typed in the bag.
  final Coupon? coupon;

  /// False for "Buy now", which leaves the bag as it is.
  final bool isFromBag;
}
