import 'dart:convert';

typedef Json = Map<String, dynamic>;

/// Rows come from several years of forms and imports, so every field is read with care.
abstract final class Read {
  static String text(Object? value, [String fallback = '']) {
    final text = value?.toString().trim() ?? '';
    return text.isEmpty ? fallback : text;
  }

  static String? textOrNull(Object? value) {
    final text = Read.text(value);
    return text.isEmpty ? null : text;
  }

  /// "₹1,299.50" and 1299.5 are the same number.
  static double number(Object? value) {
    if (value is num) return value.toDouble();
    return double.tryParse((value?.toString() ?? '').replaceAll(RegExp('[^0-9.]'), '')) ?? 0;
  }

  static int whole(Object? value) => number(value).toInt();

  static bool flag(Object? value, {bool fallback = false}) => value is bool ? value : fallback;

  static Object? decoded(Object? value) {
    if (value is! String) return value;
    if (value.trim().isEmpty) return null;
    try {
      return jsonDecode(value);
    } on FormatException {
      return null;
    }
  }

  static List<Object?> list(Object? value) {
    final decoded = Read.decoded(value);
    return decoded is List ? decoded : const [];
  }

  static List<String> texts(Object? value) => [
        for (final entry in list(value))
          if (text(entry).isNotEmpty) text(entry),
      ];

  static Json map(Object? value) {
    final decoded = Read.decoded(value);
    return decoded is Map ? Json.from(decoded) : const {};
  }

  static List<Json> maps(Object? value) => [
        for (final entry in list(value))
          if (entry is Map) Json.from(entry),
      ];

  static Map<String, int> counts(Object? value) => {
        for (final MapEntry(:key, :value) in map(value).entries) key: whole(value),
      };

  static DateTime? date(Object? value) => DateTime.tryParse(text(value));
}
