import 'dart:convert';

import 'package:flutter/foundation.dart';

typedef ShopRequestHandler = Future<Object?> Function(Object? input);

/// A problem whose text can be shown to the customer.
class ShopProblem implements Exception {
  const ShopProblem(this.message);

  final String message;
}

/// Answers what the website asks of the phone. The website's side is `native-app.ts`.
class ShopBridge {
  ShopBridge({required this.handlers, required this.runInPage});

  static const String channel = 'ReeVibesApp';
  static const String _unexpected = 'Something went wrong. Please try again.';

  final Map<String, ShopRequestHandler> handlers;

  /// Runs only while the shop's own page is open, so no other site can read an answer.
  final Future<void> Function(String script) runInPage;

  Future<void> receive(String message) async {
    final request = _read(message);
    final handler = handlers[request?['name']];
    if (request == null || handler == null) return;
    final id = request['id'];
    try {
      await _answer(id, null, await handler(request['input']));
    } on ShopProblem catch (problem) {
      await _answer(id, problem.message, null);
    } on Exception catch (error) {
      debugPrint('${request['name']} failed: $error');
      await _answer(id, _unexpected, null);
    }
  }

  Future<void> _answer(Object? id, String? problem, Object? value) async {
    if (id is! int || id == 0) return; // 0 means the page wants no answer.
    await runInPage('window.__reevibesAnswer?.($id, ${jsonEncode(problem)}, ${jsonEncode(value)})');
  }

  Map<String, dynamic>? _read(String message) {
    try {
      final decoded = jsonDecode(message);
      return decoded is Map<String, dynamic> ? decoded : null;
    } on FormatException {
      return null;
    }
  }
}
