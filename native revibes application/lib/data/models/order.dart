import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import 'bag_line.dart';
import 'review.dart';

class TrackingEvent {
  const TrackingEvent({required this.title, this.at, this.place});

  factory TrackingEvent.fromJson(Json json) =>
      TrackingEvent(title: Read.text(json['title']), at: Read.textOrNull(json['at']), place: Read.textOrNull(json['place']));

  final String title;
  final String? at;
  final String? place;
}

/// The steps a parcel goes through, or a notice when they no longer apply.
class Timeline {
  const Timeline({required this.steps, required this.current, this.notice});

  final List<String> steps;
  final int current;
  final String? notice;

  static const List<String> _orderSteps = ['Order placed', 'Confirmed', 'Shipped', 'Out for delivery', 'Delivered'];
  static const Map<String, int> _orderProgress = {
    'accepted': 1, 'confirmed': 1, 'ready to ship': 1, 'ready to dispatch': 1, 'pickup scheduled': 1, //
    'shipped': 2, 'in transit': 2, 'in-transit': 2, //
    'out for delivery': 3, 'delivered by today': 3, 'delivered by tomorrow': 3, //
    'delivered': 4, 'completed': 4,
  };
  static const Map<String, String> _orderNotices = {
    'cancelled': 'This order was cancelled.',
    'rejected': 'This order was cancelled by the store.',
    'declined': 'This order was cancelled by the store.',
    'refunded': 'This order was refunded.',
    'returned': 'This order was returned.',
    'returning to store': 'The courier could not deliver this parcel. It is on its way back to us.',
    'returned to store': 'The courier could not deliver this parcel and brought it back to us. We will contact you.',
  };
  static const List<String> _returnSteps = ['Requested', 'Approved', 'Pickup scheduled', 'On its way back', 'Item received', 'Refunded'];
  static const Map<String, int> _returnProgress = {
    'return requested': 0, 'under review': 0, 'return approved': 1, 'approved': 1, 'pickup cancelled': 1, //
    'pickup scheduled': 2, 'in transit': 3, 'item received': 4, 'refund processing': 4, 'refund failed': 4, //
    'refund completed': 5, 'refund processed': 5, 'refunded': 5,
  };

  static Timeline ofOrder(String status) =>
      Timeline(steps: _orderSteps, current: _orderProgress[_lower(status)] ?? 0, notice: _orderNotices[_lower(status)]);
  static Timeline ofReturn(String status) => Timeline(steps: _returnSteps, current: _returnProgress[_lower(status)] ?? 0);
}

String _lower(String text) => text.trim().toLowerCase();

/// Money on its way back after a cancelled order.
class OrderRefund {
  const OrderRefund({required this.status, required this.amount, this.to, this.reference, this.doneAt});

  static OrderRefund? read(Object? saved) {
    final json = Read.map(saved);
    if (json.isEmpty) return null;
    return OrderRefund(
      status: Read.text(json['status'], 'Processing'),
      amount: Read.number(json['amount']),
      to: Read.textOrNull(json['to']),
      reference: Read.textOrNull(json['reference']),
      doneAt: Read.textOrNull(json['doneAt']),
    );
  }

  final String status;
  final double amount;

  /// "ReeVibes Wallet", or what was paid with, such as "UPI (name@bank)".
  final String? to;
  final String? reference;
  final String? doneAt;

  bool get isDone => status == 'Completed';
  bool get isToWallet => (to ?? '').toLowerCase().contains('wallet');
  Timeline get timeline => Timeline(steps: const ['Order cancelled', 'Refund started', 'Refunded'], current: isDone ? 2 : 1);

  String get text {
    final money = formatMoney(amount);
    final account = isToWallet ? 'your ReeVibes wallet' : (to == null || to == 'Original payment' ? 'the account you paid with' : 'your $to');
    if (isDone) {
      if (isToWallet) return '$money is in $account. You can use it now.';
      final day = formatDay(doneAt);
      return '$money was sent back to $account${day.isEmpty ? '' : ' on $day'}. If you do not see it yet, your bank may need up to 7 working days.';
    }
    if (status == 'Failed') return 'The bank did not accept $money for $account. We are looking into it and will send it again. You do not have to do anything.';
    return '$money is going back to $account. This usually takes up to 3 days. We tell you when it is done.';
  }
}

/// What a customer may see of an order. The server leaves out how the store ships it.
class Order {
  const Order({
    required this.id,
    required this.status,
    required this.lines,
    required this.total,
    this.placedAt,
    this.deliveredAt,
    this.expectedDate,
    this.courierPartner,
    this.trackingNumber,
    this.trackingUrl,
    this.paymentDetail,
    this.refund,
    this.paymentMethod,
    this.paymentStatus,
    this.walletAmountUsed = 0,
    this.razorpayAmountPaid = 0,
    this.cancelReason,
    this.deliverTo = const {},
    this.events = const [],
  });

  factory Order.fromJson(Json json) => Order(
        id: Read.text(json['id']),
        status: Read.text(json['status'], 'Processing'),
        lines: BagLine.listFrom(json['itemsJson']),
        total: Read.number(json['total']),
        placedAt: Read.textOrNull(json['placedAt']),
        deliveredAt: Read.textOrNull(json['deliveredAt']),
        expectedDate: Read.textOrNull(json['expectedDate']),
        courierPartner: Read.textOrNull(json['courierPartner']),
        trackingNumber: Read.textOrNull(json['trackingNumber']),
        trackingUrl: Read.textOrNull(json['trackingUrl']),
        paymentDetail: Read.textOrNull(json['paymentDetail']),
        refund: OrderRefund.read(json['refund']),
        paymentMethod: Read.textOrNull(json['paymentMethod']),
        paymentStatus: Read.textOrNull(json['paymentStatus']),
        walletAmountUsed: Read.number(json['walletAmountUsed']),
        razorpayAmountPaid: Read.number(json['razorpayAmountPaid']),
        cancelReason: Read.textOrNull(json['cancelReason']),
        deliverTo: {for (final MapEntry(:key, :value) in Read.map(json['deliverTo']).entries) key: Read.text(value)},
        events: [for (final event in Read.maps(json['events'])) TrackingEvent.fromJson(event)],
      );

  static const int returnDays = 7;
  static const Set<String> _cancellable = {'processing', 'pending', 'pending approval', 'order placed', 'placed'};
  static const Set<String> _settled = {'delivered', 'cancelled', 'refunded', 'returned to store'};

  final String id;
  final String status;
  final List<BagLine> lines;
  final double total;
  final String? placedAt;
  final String? deliveredAt;
  final String? expectedDate;
  final String? courierPartner;
  final String? trackingNumber;

  /// The courier's own page, for parcels the store booked itself.
  final String? trackingUrl;

  /// What was paid with, such as "UPI (name@bank)".
  final String? paymentDetail;
  final OrderRefund? refund;
  final String? paymentMethod;
  final String? paymentStatus;
  final double walletAmountUsed;
  final double razorpayAmountPaid;
  final String? cancelReason;
  final Map<String, String> deliverTo;
  final List<TrackingEvent> events;

  String get _status => _lower(status);
  bool get isDelivered => _status == 'delivered';
  bool get isCancelled => _status == 'cancelled' || _status == 'refunded';
  bool get canCancel => _cancellable.contains(_status);
  bool get isOnItsWay => !_settled.contains(_status);

  /// Where the parcel was seen last, while it is still travelling.
  String? get lastPlace => isOnItsWay ? events.where((event) => event.place != null).firstOrNull?.place : null;
  double get listed => lines.fold(0, (sum, line) => sum + line.total);
  double get paid => walletAmountUsed + razorpayAmountPaid;

  /// Whole days left to ask for a return; 0 when it is too late or nothing arrived yet.
  int returnDaysLeft(DateTime now) {
    final delivered = DateTime.tryParse(deliveredAt ?? '');
    if (!isDelivered || delivered == null) return 0;
    final left = delivered.add(const Duration(days: returnDays)).difference(now);
    return left > Duration.zero ? (left.inMilliseconds / Duration.millisecondsPerDay).ceil() : 0;
  }

  /// The one line people look for: where is it, or when does it come.
  String headline(String today) => switch (_status) {
        'delivered' => deliveredAt == null ? 'Delivered' : 'Delivered ${formatDay(deliveredAt)}',
        'cancelled' => 'Cancelled',
        'refunded' => 'Refunded',
        'returning to store' => 'Coming back to us',
        'returned to store' => 'Back at our warehouse',
        'out for delivery' => 'Arriving today',
        _ when expectedDate == null => trackingNumber == null ? 'Getting your order ready' : 'On its way to you',
        _ => expectedDate!.compareTo(today) < 0 ? 'Running late, arriving soon' : 'Arriving ${formatDay(expectedDate)}',
      };

  /// What was paid for these pieces: a coupon on the whole bag lowers each by the same share. The server does the same sum.
  double refundFor(BagLine line, int units) {
    final money = paid == 0 ? total : paid;
    final counted = money < total ? money : total;
    if (listed <= 0) return counted;
    final share = (line.price * units * counted * 100 / listed).round() / 100;
    return share < money ? share : money;
  }

  /// Pieces of this line that could still be sent back.
  int returnableUnits(BagLine line, List<ReturnRequest> returns) {
    final back = returns
        .where((entry) => entry.orderId == id && entry.productId == line.productId && _lower(entry.status) != 'rejected')
        .where((entry) => entry.selectedSize == null || entry.selectedSize == line.selectedSize)
        .fold(0, (sum, entry) => sum + entry.qty);
    return line.qty > back ? line.qty - back : 0;
  }
}

/// "S × 1, M × 2", or just the size.
String sizesOf(BagLine line) {
  final several = [for (final entry in line.sizeBreakdown.entries) if (entry.value > 0) entry];
  if (several.length > 1) return several.map((entry) => '${entry.key} × ${entry.value}').join(', ');
  return several.firstOrNull?.key ?? line.selectedSize;
}

class ReturnRequest {
  const ReturnRequest({
    required this.id,
    required this.orderId,
    required this.productId,
    required this.productName,
    required this.status,
    this.reason = '',
    this.photos = const [],
    this.selectedSize,
    this.qty = 1,
    this.refundAmount = 0,
    this.refundDate,
    this.refundReference,
    this.rejectionReason,
    this.requestedAt,
    this.events = const [],
  });

  factory ReturnRequest.fromJson(Json json) => ReturnRequest(
        id: Read.text(json['id']),
        orderId: Read.text(json['orderId']),
        productId: Read.text(json['productId']),
        productName: Read.text(json['productName']),
        status: Read.text(json['status'], 'Return Requested'),
        reason: Read.text(json['reason']),
        photos: readPhotos(json['images']),
        selectedSize: Read.textOrNull(json['selectedSize']),
        qty: Read.whole(json['qty']) < 1 ? 1 : Read.whole(json['qty']),
        refundAmount: Read.number(json['refundAmount']),
        refundDate: Read.textOrNull(json['refundDate']),
        refundReference: Read.textOrNull(json['razorpayRefundId'] ?? json['walletTransactionId'] ?? json['refundTransactionId']),
        rejectionReason: Read.textOrNull(json['rejectionReason']),
        requestedAt: Read.textOrNull(json['requestedAt']),
        events: [for (final event in Read.maps(json['events'])) TrackingEvent.fromJson(event)],
      );

  static const Map<String, String> _next = {
    'return requested': 'We are looking at your request. This usually takes a day.',
    'return approved': 'Approved. A courier will collect the piece from your address.',
    'pickup scheduled': 'Keep the piece packed. The courier is coming to collect it.',
    'in transit': 'The piece is on its way back to us.',
    'item received': 'We have the piece and are checking it. Your refund comes next.',
    'refund processing': 'Your refund is being sent.',
    'refund failed': 'The bank did not accept the refund. We are sending it again.',
    'pickup cancelled': 'The courier could not collect it. We are arranging a new pickup.',
  };

  final String id;
  final String orderId;
  final String productId;
  final String productName;
  final String status;
  final String reason;
  final List<String> photos;
  final String? selectedSize;
  final int qty;
  final double refundAmount;
  final String? refundDate;
  final String? refundReference;
  final String? rejectionReason;
  final String? requestedAt;
  final List<TrackingEvent> events;

  bool get isRejected => _lower(status) == 'rejected';
  bool get isRefunded => _lower(status) == 'refund completed';
  bool get isOpen => !isRejected && !isRefunded;
  String? get whatHappensNext => _next[_lower(status)];
}

class MyReview {
  const MyReview({required this.rating, required this.comment, required this.photos});

  final int rating;
  final String comment;
  final List<String> photos;
}

/// A piece that was delivered, with the customer's review if they wrote one.
class Purchase {
  const Purchase({required this.orderId, required this.productId, required this.name, required this.image, this.review});

  factory Purchase.fromJson(Json json) {
    final review = Read.map(json['review']);
    return Purchase(
      orderId: Read.text(json['orderId']),
      productId: Read.text(json['productId']),
      name: Read.text(json['name']),
      image: Read.text(json['image']),
      review: review.isEmpty
          ? null
          : MyReview(rating: Read.whole(review['rating']), comment: Read.text(review['comment']), photos: readPhotos(review['images'])),
    );
  }

  final String orderId;
  final String productId;
  final String name;
  final String image;
  final MyReview? review;
}
