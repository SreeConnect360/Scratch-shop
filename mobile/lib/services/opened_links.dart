import 'package:flutter/services.dart';

/// Shop links that were tapped in other apps. MainActivity.kt hands them over.
class OpenedLinks {
  static const MethodChannel _channel = MethodChannel('com.reevibes.app/links');

  /// The link that started the app, if any; later ones go to [onOpen].
  Future<String?> listen(void Function(String link) onOpen) {
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'open' && call.arguments is String) onOpen(call.arguments as String);
    });
    return _channel.invokeMethod<String>('first');
  }
}
