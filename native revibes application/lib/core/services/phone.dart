import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';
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

/// Shows PDF files and keeps them on the phone, with Android's own tools (Documents.kt).
class Documents {
  static const MethodChannel _channel = MethodChannel('com.reevibes.app/documents');
  static const AppProblem _unreadable = AppProblem('This phone could not open the document.');

  /// Every page as a picture, [width] dots wide.
  Future<List<Uint8List>> pages(Uint8List file, {required int width}) async {
    try {
      return await _channel.invokeListMethod<Uint8List>('pages', {'file': file, 'width': width}) ?? (throw _unreadable);
    } on PlatformException catch (error) {
      debugPrint('PDF: ${error.message}');
      throw _unreadable;
    }
  }

  /// Puts the file into Downloads and answers where it is. Before Android 10 that needs a permission, so the phone's
  /// share screen opens instead and the answer is null.
  Future<String?> save(Uint8List file, {required String name}) async {
    try {
      final place = await _channel.invokeMethod<String>('save', {'file': file, 'name': name});
      if (place == null) await SharePlus.instance.share(ShareParams(files: [XFile.fromData(file, name: name, mimeType: 'application/pdf')], fileNameOverrides: [name]));
      return place;
    } on PlatformException catch (error) {
      debugPrint('Saving $name: ${error.message}');
      throw const AppProblem('The file could not be saved. Please check that your phone has free space.');
    }
  }

  Future<void> open(String place) => _channel.invokeMethod<void>('open', place);
}

/// The phone's own screen: its navigation keys, and what others may see of a page.
class PhoneScreen {
  static const MethodChannel _channel = MethodChannel('com.reevibes.app/screen');

  /// True with Back, Home and Recents at the bottom, false for gestures, null when the phone does not say.
  Future<bool?> hasKeys() async {
    try {
      return await _channel.invokeMethod<bool>('hasKeys');
    } on MissingPluginException {
      return null;
    }
  }

  /// Keeps a page out of screenshots, screen recordings and shared screens.
  Future<void> protect({required bool isOn}) async {
    try {
      await _channel.invokeMethod<void>('protect', isOn);
    } on MissingPluginException {
      debugPrint('Only a phone can protect its screen.');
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
