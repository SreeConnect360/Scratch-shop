import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import 'providers.dart';

typedef DeliveryAnswer = ({bool isPossible, String text});

/// The courier's own arrival day for a parcel from the warehouse.
final Provider<Future<DeliveryAnswer> Function(String pincode)> deliveryProvider = Provider((ref) => (pincode) async {
      final reply = Read.map(await ref.read(apiProvider).get('/api/delivery-estimate?pincode=$pincode'));
      final day = formatDay(Read.textOrNull(reply['date']));
      return reply['available'] == true && day.isNotEmpty
          ? (isPossible: true, text: 'Order today, arrives by $day')
          : (isPossible: false, text: "We can't deliver to $pincode yet.");
    });
