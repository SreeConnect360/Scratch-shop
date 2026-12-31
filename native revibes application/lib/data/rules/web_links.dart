/// The website's addresses, as admins paste them and other apps share them, turned into pages of this app.
abstract final class WebLinks {
  static const Set<String> _ownHosts = {'reevibes.com', 'www.reevibes.com'};
  static const Map<String, String> _tagByPath = {'new-arrivals': 'New', 'trending': 'Trending', 'bestsellers': 'Bestsellers'};
  static const Map<String, String> _genderByPath = {'women': 'Women', 'men': 'Men', 'unisex': 'Unisex'};
  static const Map<String, String> _tiles = {
    'women': '/categories/women', 'men': '/categories/men', 'unisex': '/categories/unisex', //
    'new arrivals': '/new-arrivals', 'new': '/new-arrivals', 'trending': '/trending', 'collections': '/collections', //
    'best sellers': '/bestsellers', 'bestsellers': '/bestsellers',
  };
  static const Set<String> _pages = {
    'wishlist', 'about', 'contact', 'privacy', 'terms', 'shipping', 'returns', 'login', 'register', 'notifications', //
  };

  /// A page of this app, or null when the address belongs in the browser.
  static String? toAppPage(String? address) {
    final clean = (address ?? '').trim();
    if (clean.isEmpty) return '/browse';
    final uri = Uri.tryParse(clean);
    if (uri == null) return '/browse';
    if (uri.hasScheme && !(uri.isScheme('https') || uri.isScheme('http')) || uri.hasAuthority && !_ownHosts.contains(uri.host)) return null;
    final [...segments] = uri.pathSegments.where((segment) => segment.isNotEmpty).toList();
    final search = uri.queryParameters;
    if (segments.isEmpty) return '/';
    final first = segments.first;
    final second = segments.length > 1 ? segments[1] : null;
    if (_pages.contains(first)) return '/$first';
    return switch (first) {
      'product' when second != null => '/product/${Uri.encodeComponent(second)}',
      'cart' || 'checkout' => '/?tab=bag',
      'shop' => '/browse',
      'search' => _page('/browse', {'q': second == null ? search['q'] ?? '' : _toWords(second)}),
      'account' => _accountPage(second ?? search['tab']),
      'orders' => _ordersPage(second ?? search['tab'], search['order']),
      'brand' when second != null => _page('/browse', {'brand': second}),
      'category' when second != null => _page('/browse', {'category': second}),
      _ => _browse(segments, search),
    };
  }

  /// A tile left on the plain catalogue address opens the section it is named after.
  static String? forTile(String name, String address) {
    final page = toAppPage(address);
    return page == '/browse' ? toAppPage(_tiles[name.trim().toLowerCase()]) : page;
  }

  static String _accountPage(String? tab) => switch (tab) {
        'orders' => '/orders',
        'coupons' => '/coupons',
        'addresses' => '/addresses',
        'profile' => '/profile',
        _ => '/?tab=account',
      };

  static String _ordersPage(String? tab, String? order) {
    if (order != null && order.isNotEmpty) return '/orders/${Uri.encodeComponent(order)}';
    return tab == 'returns' ? '/my-returns' : '/orders';
  }

  static String _toWords(String segment) => segment.replaceAll('-', ' ').replaceAll('_', '-');

  static String _browse(List<String> segments, Map<String, String> search) {
    final [first, ...others] = segments;
    final found = <String, String>{...search};
    var rest = others;
    if (first == 'collections') {
      if (others.isEmpty) return '/collections';
      found['bucketId'] = others.first;
      rest = others.sublist(1);
    } else if (first == 'brands' && others.isNotEmpty) {
      found['brand'] = others.first;
      rest = others.sublist(1);
    } else if (_tagByPath[first] case final tag?) {
      found['tag'] = tag;
    } else if (first != 'categories') {
      return '/not-found';
    }
    if (rest.isNotEmpty && _genderByPath[rest.first] != null) {
      found['gender'] = _genderByPath[rest.first]!;
      rest = rest.sublist(1);
    }
    if (rest.isNotEmpty && rest.first != 'search') {
      found['category'] = rest.first;
      rest = rest.sublist(1);
    }
    if (rest.length > 1 && rest.first == 'search') found['q'] = _toWords(rest[1]);
    if (found['view'] == 'collections' && !found.containsKey('bucketId')) return '/collections';
    return _page('/browse', found);
  }

  static String _page(String path, Map<String, String> search) {
    final given = {for (final entry in search.entries) if (entry.value.isNotEmpty) entry.key: entry.value};
    return given.isEmpty ? path : Uri(path: path, queryParameters: given).toString();
  }
}
