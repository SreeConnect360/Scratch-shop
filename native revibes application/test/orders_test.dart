import 'package:flutter_test/flutter_test.dart';
import 'package:reevibes_native/core/utils/format.dart';
import 'package:reevibes_native/core/utils/json.dart';
import 'package:reevibes_native/data/models/address.dart';
import 'package:reevibes_native/data/models/order.dart';
import 'package:reevibes_native/data/models/review.dart';
import 'package:reevibes_native/data/rules/passwords.dart';

Order order(String status, [Json more = const {}]) => Order.fromJson({
      'id': 'o1',
      'status': status,
      'total': 900,
      'itemsJson': '[{"productId":"a","name":"A","price":"₹500","qty":2,"selectedSize":"M"}]',
      ...more,
    });

void main() {
  final now = DateTime.utc(2026, 12, 28, 12);

  test('an unreadable list of pieces is empty, not a crash', () {
    expect(order('Processing').lines.single.price, 500);
    expect(order('Processing', {'itemsJson': '{oops'}).lines, isEmpty);
  });

  test('a return is possible for seven days, for pieces not sent back yet', () {
    final delivered = order('Delivered', {'deliveredAt': '2026-12-25T12:00:00Z'});
    expect(delivered.returnDaysLeft(now), 4);
    expect(order('Delivered', {'deliveredAt': '2026-12-20T12:00:00Z'}).returnDaysLeft(now), 0);
    expect(order('Shipped').returnDaysLeft(now), 0);
    ReturnRequest sentBack(String status) => ReturnRequest(id: 'r', orderId: 'o1', productId: 'a', productName: 'A', status: status, qty: 1);
    expect(delivered.returnableUnits(delivered.lines.single, [sentBack('In Transit')]), 1);
    expect(delivered.returnableUnits(delivered.lines.single, [sentBack('Rejected')]), 2);
  });

  test('refunds what was paid after the discount', () => expect(order('Delivered').refundFor(order('Delivered').lines.single, 1), 450));

  test('tells where a refund is', () {
    Order cancelled(Json refund) => order('Cancelled', {'refund': refund});
    expect(cancelled({'status': 'Processing', 'amount': 900, 'to': 'UPI (a@b)'}).refund!.text, '₹900 is going back to your UPI (a@b). This usually takes up to 3 days. We tell you when it is done.');
    expect(cancelled({'status': 'Completed', 'amount': 900, 'to': 'ReeVibes Wallet'}).refund!.text, '₹900 is in your ReeVibes wallet. You can use it now.');
    expect(cancelled({'status': 'Completed', 'amount': 900, 'to': 'Original payment', 'doneAt': '2026-12-28T08:00:00Z'}).refund!.text, contains('sent back to the account you paid with on Mon, 28 Dec'));
    expect(order('Cancelled').refund, isNull);
  });

  test('only orders that have not left can be cancelled', () {
    expect(order('Processing').canCancel, isTrue);
    expect(order('Shipped').canCancel, isFalse);
  });

  test('says when the parcel arrives', () {
    expect(order('Shipped', {'expectedDate': '2026-12-30'}).headline('2026-12-28'), 'Arriving Wed, 30 Dec');
    expect(order('Shipped', {'expectedDate': '2026-12-20'}).headline('2026-12-28'), 'Running late, arriving soon');
    expect(Timeline.ofOrder('Out for Delivery').current, 3);
    expect(Timeline.ofOrder('Cancelled').notice, isNotNull);
  });

  test('photo paths get the server\'s address, full addresses stay', () {
    expect(readPhotos('/api/photos/1, https://x.com/a.jpg'), ['https://api.reevibes.com/api/photos/1', 'https://x.com/a.jpg']);
  });

  test('asks for whatever the courier needs', () {
    const good = Address(name: 'A', phone: '9876543210', street: '1 Road', city: 'Pune', state: 'Maharashtra', pincode: '411001');
    expect(good.problem, isNull);
    expect(good.copyWith(pincode: '011001').problem, contains('pincode'));
    expect(good.copyWith(phone: '123').problem, contains('phone'));
    expect(good.copyWith(state: '').problem, contains('state'));
  });

  test('shows days as in India', () {
    expect(formatDay('2026-12-28'), 'Mon, 28 Dec');
    expect(formatDay('2026-12-28T20:00:00Z'), 'Tue, 29 Dec');
    expect(formatDay('soon'), '');
    expect(formatMoney(123456.5), '₹1,23,456.5');
  });

  test('passwords follow the server\'s rules', () {
    expect(passwordProblem('short', 'short'), isNotNull);
    expect(passwordProblem('Abcdef1@', 'Abcdef1@'), isNull);
    expect(passwordProblem('Abcdef1@', 'other'), 'Passwords do not match.');
    expect(isEmail('a@b.co') && !isEmail('a@b'), isTrue);
  });
}
