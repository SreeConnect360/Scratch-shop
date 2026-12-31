import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../config/app_config.dart';
import '../errors/app_problem.dart';
import '../utils/json.dart';

/// Talks to the shop's server and to its database, always as the current customer.
class ApiClient {
  ApiClient({required this.readToken, required this.onSessionEnded, Dio? dio})
      : _dio = dio ??
            Dio(BaseOptions(
              connectTimeout: const Duration(seconds: 12),
              sendTimeout: const Duration(seconds: 40),
              // The server can need a while for its first answer after a quiet period.
              receiveTimeout: const Duration(seconds: 45),
              validateStatus: (_) => true,
            ));

  static const int _unauthorized = 401;

  final Dio _dio;
  final String? Function() readToken;

  /// Gets the token that was refused, so a newer sign-in is not thrown away with it.
  final void Function(String token) onSessionEnded;

  Future<Object?> get(String path) => _send('GET', path);
  Future<Object?> post(String path, [Object? body = const <String, Object?>{}]) => _send('POST', path, body);
  Future<Object?> put(String path, Object? body) => _send('PUT', path, body);
  Future<Object?> delete(String path) => _send('DELETE', path);

  /// A printable page, such as an invoice.
  Future<String> page(String path) async {
    final token = readToken();
    final reply = await _request('GET', '${AppConfig.apiUrl}$path', headers: _apiHeaders(), type: ResponseType.plain);
    _checkSession(reply, token);
    if (!_isFine(reply)) throw const AppProblem('The document could not be loaded.');
    return reply.data?.toString() ?? '';
  }

  /// Headers for a photo that only its owner may see. They are never sent to another host.
  Map<String, String> photoHeaders(String url) => url.startsWith('${AppConfig.apiUrl}/api/photos/') ? _apiHeaders() : const {};

  Future<Object?> _send(String method, String path, [Object? body]) async {
    final token = readToken();
    final reply = await _request(method, '${AppConfig.apiUrl}$path', headers: _apiHeaders(), body: body);
    _checkSession(reply, token);
    if (_isFine(reply)) return reply.data;
    final data = reply.data;
    final message = data is Map ? Read.textOrNull(data['message']) : null;
    throw AppProblem(message ?? AppProblem.unknown.message, isSignedOut: reply.statusCode == _unauthorized);
  }

  /// Rows of a database table. Row rules return only what this customer may see.
  Future<List<Json>> rows(String query) async {
    final reply = await _request('GET', '${AppConfig.databaseUrl}/$query', headers: _databaseHeaders());
    if (!_isFine(reply)) {
      debugPrint('Database answered ${reply.statusCode} for ${query.split('?').first}');
      throw AppProblem.unknown;
    }
    return Read.maps(reply.data);
  }

  /// Changes rows and returns the ones that were really changed. With an ended session that is none.
  Future<List<Json>> change(String method, String query, {Object? body, String prefer = 'return=representation'}) async {
    final reply = await _request(
      method,
      '${AppConfig.databaseUrl}/$query',
      headers: {..._databaseHeaders(), 'Prefer': prefer},
      body: body,
    );
    if (!_isFine(reply)) {
      debugPrint('Database refused $method ${query.split('?').first}: ${reply.statusCode}');
      throw AppProblem.unknown;
    }
    return Read.maps(reply.data);
  }

  /// Another public service, such as the postal pincode directory. No session is sent.
  Future<Object?> outside(String url) async {
    final reply = await _request('GET', url, headers: const {'Accept': 'application/json'});
    return _isFine(reply) ? Read.decoded(reply.data) ?? reply.data : null;
  }

  Map<String, String> _apiHeaders() {
    final token = readToken();
    return {'Accept': 'application/json', if (token != null) 'Authorization': 'Bearer $token'};
  }

  Map<String, String> _databaseHeaders() {
    final token = readToken();
    return {
      'apikey': AppConfig.databasePublicKey,
      'Authorization': 'Bearer ${AppConfig.databasePublicKey}',
      'Accept': 'application/json',
      'x-reevibes-token': ?token,
    };
  }

  Future<Response<Object?>> _request(
    String method,
    String url, {
    required Map<String, String> headers,
    Object? body,
    ResponseType type = ResponseType.json,
  }) async {
    try {
      return await _dio.request<Object?>(
        url,
        data: body == null ? null : jsonEncode(body),
        options: Options(method: method, headers: headers, responseType: type, contentType: body == null ? null : 'application/json'),
      );
    } on DioException catch (error) {
      debugPrint('$method ${Uri.parse(url).path}: ${error.type.name}');
      throw AppProblem.offline;
    }
  }

  static bool _isFine(Response<Object?> reply) => (reply.statusCode ?? 0) ~/ 100 == 2;

  void _checkSession(Response<Object?> reply, String? token) {
    if (reply.statusCode == _unauthorized && token != null) onSessionEnded(token);
  }
}
