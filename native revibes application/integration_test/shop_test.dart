import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:reevibes_native/features/home/bottom_bar.dart';
import 'package:reevibes_native/main.dart' as app;
import 'package:reevibes_native/shared/widgets/product_card.dart';

/// Runs on a phone against the live shop as a guest. It only reads, and keeps its bag on the phone.
/// No sign-in, no order and no message to anyone.
void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  Future<void> waitFor(WidgetTester tester, Finder what, {int seconds = 40}) async {
    for (var round = 0; round < seconds * 4 && what.evaluate().isEmpty; round++) {
      await tester.pump(const Duration(milliseconds: 250));
    }
    expect(what, findsWidgets);
  }

  Finder tab(String name) => find.descendant(of: find.byType(ShopBottomBar), matching: find.text(name)).last;

  testWidgets('a guest finds a piece, puts it in the bag and is asked to sign in', (tester) async {
    await app.main();
    await waitFor(tester, find.byType(ShopBottomBar));
    // The start screen lies on top at first.
    await tester.pump(const Duration(seconds: 4));

    await tester.tap(tab('Shop'));
    await waitFor(tester, find.byType(ProductCard));
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.byType(ProductCard).first);
    await waitFor(tester, find.text('Add to bag'));
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.text('Add to bag').last);
    await waitFor(tester, find.text('View bag'));
    await tester.tap(find.text('View bag'));
    await waitFor(tester, find.text('Check out'));
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.text('Check out'));
    await waitFor(tester, find.text('Sign in to order'));

    // Leave the phone as it was.
    await tester.pageBack();
    await waitFor(tester, find.byIcon(Icons.delete_outline_rounded));
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.byIcon(Icons.delete_outline_rounded).first);
    await waitFor(tester, find.text('Remove from your bag?'));
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.text('Remove').last);
    await waitFor(tester, find.text('Your bag is empty'));
  });
}
