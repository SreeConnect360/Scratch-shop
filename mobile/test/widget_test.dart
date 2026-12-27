import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:reevibes_app/app.dart';

import 'bundled_fonts.dart';

void main() {
  setUpAll(bundleFonts);

  testWidgets('App smoke test', (WidgetTester tester) async {
    // Build our app and trigger a frame.
    await tester.pumpWidget(const ReeVibesApp());

    // Verify that splash screen renders
    expect(find.byType(ReeVibesApp), findsOneWidget);

    // The splash screen waits before it opens the shop; close the app and let that wait end.
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 2));
  });
}
