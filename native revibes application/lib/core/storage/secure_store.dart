import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Encrypted with a key that never leaves this phone. Holds the session and everything personal.
class SecureStore {
  SecureStore([this._storage = const FlutterSecureStorage()]);

  static const String session = 'session';
  static const String account = 'account';
  static const String orders = 'orders';
  static const String paidOrder = 'paid_order';
  static const String pushToken = 'push_token';

  final FlutterSecureStorage _storage;

  Future<Object?> read(String key) async {
    try {
      final text = await _storage.read(key: key);
      return text == null ? null : jsonDecode(text);
    } on PlatformException catch (error) {
      debugPrint('Encrypted storage could not be read: ${error.code}');
      return null;
    } on FormatException {
      return null;
    }
  }

  Future<void> write(String key, Object? value) async {
    try {
      value == null ? await _storage.delete(key: key) : await _storage.write(key: key, value: jsonEncode(value));
    } on PlatformException catch (error) {
      debugPrint('Encrypted storage could not be written: ${error.code}');
    }
  }

  /// Everything about the customer leaves the phone with them. A paid order that is still being recorded stays.
  Future<void> forgetCustomer() async {
    for (final key in [session, account, orders, pushToken]) {
      await write(key, null);
    }
  }
}

/// For tests.
class MemorySecureStore extends SecureStore {
  final Map<String, Object?> values = {};

  @override
  Future<Object?> read(String key) async => values[key];

  @override
  Future<void> write(String key, Object? value) async => value == null ? values.remove(key) : values[key] = value;
}
