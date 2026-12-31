import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// Tests normally draw every letter as a wide square. The real font shows what really fits.
Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  TestWidgetsFlutterBinding.ensureInitialized();
  final flutter = Platform.environment['FLUTTER_ROOT'];
  final roboto = '$flutter/bin/cache/artifacts/material_fonts/Roboto';
  // About as wide as the serif font of Android phones.
  const georgia = 'C:/Windows/Fonts/georgia';
  await _load('Roboto', ['$roboto-Regular.ttf', '$roboto-Medium.ttf', '$roboto-Bold.ttf']);
  await _load('serif', File('$georgia.ttf').existsSync() ? ['$georgia.ttf', '${georgia}b.ttf'] : ['$roboto-Regular.ttf', '$roboto-Bold.ttf']);
  await testMain();
}

Future<void> _load(String family, List<String> files) async {
  final font = FontLoader(family);
  for (final file in files.map(File.new).where((file) => file.existsSync())) {
    font.addFont(file.readAsBytes().then(ByteData.sublistView));
  }
  await font.load();
}
