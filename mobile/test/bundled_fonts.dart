import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

const _families = ['Outfit', 'PlayfairDisplay'];
const _weights = ['Thin', 'ExtraLight', 'Light', 'Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold', 'Black'];

/// Offers Flutter's own Roboto as the app's Google fonts, so that screens can be tested without the internet.
void bundleFonts() {
  final font = File('${Platform.environment['FLUTTER_ROOT']}/bin/cache/artifacts/material_fonts/Roboto-Regular.ttf')
      .readAsBytesSync();
  final manifest = {
    for (final family in _families)
      for (final weight in _weights)
        'fonts/$family-$weight.ttf': [
          {'asset': 'fonts/$family-$weight.ttf'}
        ],
  };
  TestWidgetsFlutterBinding.ensureInitialized()
      .defaultBinaryMessenger
      .setMockMessageHandler('flutter/assets', (message) async {
    final key = Uri.decodeFull(utf8.decode(message!.buffer.asUint8List(message.offsetInBytes, message.lengthInBytes)));
    if (key == 'AssetManifest.bin') return const StandardMessageCodec().encodeMessage(manifest);
    return manifest.containsKey(key) ? ByteData.sublistView(font) : null;
  });
}
