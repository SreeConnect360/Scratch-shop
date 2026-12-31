import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../errors/app_problem.dart';

/// Shop links that were tapped in other apps. MainActivity.kt hands them over.
class OpenedLinks {
  static const MethodChannel _channel = MethodChannel('com.reevibes.app/links');

  /// The link that started the app, if any; later ones go to [onOpen].
  Future<String?> listen(void Function(String link) onOpen) async {
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'open' && call.arguments is String) onOpen(call.arguments as String);
    });
    try {
      return await _channel.invokeMethod<String>('first');
    } on MissingPluginException {
      return null;
    }
  }
}

/// Android's own "print or save as PDF" screen.
class Documents {
  static const MethodChannel _channel = MethodChannel('com.reevibes.app/documents');

  Future<void> print(String html, {required String name}) async {
    try {
      await _channel.invokeMethod<void>('print', {'html': html, 'name': name});
    } on PlatformException catch (error) {
      debugPrint('Print: ${error.message}');
      throw const AppProblem('This phone could not open the document.');
    }
  }
}

/// Opens websites, email and phone apps. Only addresses other apps are meant to get.
Future<bool> openOutside(String address) async {
  final uri = Uri.tryParse(address);
  if (uri == null || !const {'https', 'http', 'mailto', 'tel'}.contains(uri.scheme)) return false;
  try {
    return await launchUrl(uri, mode: LaunchMode.externalApplication);
  } on PlatformException catch (error) {
    debugPrint('No app opens ${uri.scheme}: ${error.message}');
    return false;
  }
}
