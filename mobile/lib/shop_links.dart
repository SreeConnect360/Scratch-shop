/// Decides which addresses belong to the shop and which open in another app.
class ShopLinks {
  const ShopLinks(this.shop);

  final Uri shop;

  bool contains(Uri address) =>
      address.scheme == shop.scheme &&
      address.port == shop.port &&
      (address.host == shop.host || address.host == 'www.${shop.host}');

  /// Google's sign-in web page. A sign-in there stays in the browser, so the app never opens it.
  bool isGoogleSignIn(Uri address) => address.host == 'accounts.google.com';

  /// The shop page for a path or link from a notification or another app; the home page for anything else.
  Uri pageFor(String? link) {
    final address = Uri.tryParse(link ?? '');
    if (address == null) return shop;
    if (address.hasScheme || address.hasAuthority) {
      final isShop = contains(address) || (address.scheme == 'https' && address.host == 'www.${shop.host}');
      return isShop ? address : shop;
    }
    return address.path.startsWith('/') ? shop.resolveUri(address) : shop;
  }
}
