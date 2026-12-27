import 'package:flutter_test/flutter_test.dart';
import 'package:reevibes_app/shop_links.dart';

void main() {
  final shop = Uri.parse('https://reevibes.com');
  final links = ShopLinks(shop);

  test('keeps the shop in the app and sends every other address to its own app', () {
    expect(links.contains(Uri.parse('https://reevibes.com/product/shirt')), isTrue);
    expect(links.contains(Uri.parse('https://www.reevibes.com/')), isTrue);
    for (final other in [
      'https://reevibes.com.evil.example/',
      'https://evil.example/reevibes.com',
      'http://reevibes.com/',
      'https://reevibes.com:8443/',
      'upi://pay?pa=x',
      'mailto:a@example.com',
      'javascript:alert(1)',
    ]) {
      expect(links.contains(Uri.parse(other)), isFalse, reason: other);
    }
  });

  test("knows Google's sign-in page, which must not open in the browser", () {
    expect(links.isGoogleSignIn(Uri.parse('https://accounts.google.com/o/oauth2/v2/auth?client_id=x')), isTrue);
    expect(links.isGoogleSignIn(Uri.parse('https://www.google.com/maps')), isFalse);
    expect(links.isGoogleSignIn(Uri.parse('https://accounts.google.com.evil.example/')), isFalse);
  });

  test('opens the page of a notification', () {
    expect(links.pageFor('/orders?order=ORD-1').toString(), 'https://reevibes.com/orders?order=ORD-1');
    expect(links.pageFor('https://www.reevibes.com/cart').toString(), 'https://www.reevibes.com/cart');
  });

  test('opens the home page for links that are not ours', () {
    for (final link in [null, '', 'orders', '//evil.example/x', 'https://evil.example/', 'javascript:alert(1)', '::bad::']) {
      expect(links.pageFor(link), shop, reason: '$link');
    }
  });
}
