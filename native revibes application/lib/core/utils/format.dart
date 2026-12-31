import 'package:intl/intl.dart';

final NumberFormat _indian = NumberFormat('#,##,##0.##', 'en_IN');

String formatMoney(num amount) => '₹${_indian.format(amount)}';

const Duration _indiaOffset = Duration(hours: 5, minutes: 30);

/// The shop runs on Indian time, wherever the phone is.
DateTime toIndia(DateTime moment) => moment.toUtc().add(_indiaOffset);

String todayInIndia([DateTime? now]) => DateFormat('yyyy-MM-dd').format(toIndia(now ?? DateTime.now()));

final RegExp _dateOnly = RegExp(r'^\d{4}-\d{2}-\d{2}$');

/// "Mon, 28 Dec". Empty for a missing or broken date.
String formatDay(String? value) {
  final date = DateTime.tryParse(value ?? '');
  if (date == null) return '';
  return DateFormat('EEE, d MMM').format(_dateOnly.hasMatch(value!) ? date : toIndia(date));
}

String formatMoment(String? value) {
  final date = DateTime.tryParse(value ?? '');
  return date == null ? '' : DateFormat('d MMM, h:mm a').format(toIndia(date));
}

String formatAge(DateTime at, DateTime now) {
  final minutes = now.difference(at).inMinutes;
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return '$minutes min ago';
  if (minutes < 24 * 60) return '${minutes ~/ 60} h ago';
  final days = minutes ~/ (24 * 60);
  return days == 1 ? 'Yesterday' : '$days days ago';
}

String countOf(int count, String one, [String? many]) => '$count ${count == 1 ? one : many ?? '${one}s'}';

String formatNumber(num value) => _indian.format(value);
