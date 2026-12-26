import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Keeps the signed-in customer's backend session in the platform's secure storage.
class SessionStore {
  SessionStore._();
  static final SessionStore instance = SessionStore._();

  static const String _tokenKey = 'reevibes_session_token';
  static const String _userIdKey = 'reevibes_session_user';

  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  Future<void>? _loading;
  String? _token;
  String? _userId;

  String? get token => _token;
  String? get userId => _userId;

  Future<void> load() => _loading ??= _read();

  Future<void> save({required String token, required String userId}) async {
    _token = token;
    _userId = userId;
    await _storage.write(key: _tokenKey, value: token);
    await _storage.write(key: _userIdKey, value: userId);
  }

  Future<void> clear() async {
    _token = null;
    _userId = null;
    await _storage.delete(key: _tokenKey);
    await _storage.delete(key: _userIdKey);
  }

  Future<void> _read() async {
    try {
      _token = await _storage.read(key: _tokenKey);
      _userId = await _storage.read(key: _userIdKey);
    } on Exception catch (e) {
      debugPrint('Stored session could not be read: $e');
    }
  }
}
