import 'package:flutter_test/flutter_test.dart';
import 'package:reevibes_native/data/models/bag_line.dart';
import 'package:reevibes_native/data/models/collection.dart';
import 'package:reevibes_native/data/models/coupon.dart';
import 'package:reevibes_native/data/models/product.dart';
import 'package:reevibes_native/data/models/review.dart';
import 'package:reevibes_native/data/rules/bag_rules.dart';
import 'package:reevibes_native/data/rules/homepage.dart';
import 'package:reevibes_native/data/rules/product_groups.dart';
import 'package:reevibes_native/data/rules/shop_filter.dart';
import 'package:reevibes_native/data/rules/web_links.dart';

Product piece(
  String id, {
  double price = 1000,
  Map<String, int> stock = const {'S': 2, 'M': 5},
  String category = 'Shirts',
  String gender = 'Men',
  String visibility = 'VISIBLE',
  String color = '',
}) =>
    Product(id: id, name: 'Piece $id', house: 'House', price: price, sizes: stock.keys.toList(), stockPerSize: stock, category: category, gender: gender, visibility: visibility, color: color);

BagLine line(String id, {String size = 'M', int qty = 1, double price = 1000, String? coupon, Map<String, int> sizes = const {}}) =>
    BagLine(productId: id, name: 'Piece $id', house: 'House', price: price, image: '', qty: qty, selectedSize: size, appliedCoupon: coupon, sizeBreakdown: sizes);

void main() {
  const half = Coupon(code: 'HALF', discount: 50, kind: CouponKind.percentage);

  group('bag', () {
    test('the same piece in the same size grows, the newest comes first', () {
      final bag = addToBag([line('a'), line('b')], line('b', qty: 2));
      expect(bag.map((entry) => (entry.productId, entry.qty)), [('b', 3), ('a', 1)]);
      expect(addToBag(bag, line('b', size: 'S')).length, 3);
    });

    test('several sizes in one line add up', () {
      final first = line('a').withSizes({'S': 1, 'M': 1});
      final [grown] = addToBag([first], line('a').withSizes({'M': 2}));
      expect(grown.sizeBreakdown, {'S': 1, 'M': 3});
      expect(grown.qty, 4);
      expect(grown.selectedSize, 'Multi-Size (S: 1, M: 3)');
    });

    test('shows sold-out and hidden pieces as unavailable, drops deleted ones, uses today\'s price', () {
      final products = [piece('a', price: 900), piece('b', stock: {'M': 0}), piece('c', visibility: 'HIDDEN')];
      final bag = checkBag([line('a'), line('b'), line('c'), line('gone')], products, const []);
      expect(bag.map((entry) => entry.productId), ['a', 'b', 'c']);
      expect(bag.first.price, 900);
      expect(bag.map((entry) => entry.unavailable != null), [false, true, true]);
    });

    test('judges nothing before the catalogue is loaded', () => expect(checkBag([line('x')], const [], const []).length, 1));

    test('a product page coupon comes off today\'s price, and is dropped once it no longer works', () {
      final products = [piece('a', price: 800)];
      expect(checkBag([line('a', price: 500, coupon: 'HALF')], products, const [half]).single.price, 400);
      expect(checkBag([line('a', price: 500, coupon: 'OLD')], products, const [half]).single.price, 800);
    });

    test('stops a payment when a piece is gone, dearer or short', () {
      expect(findCheckoutProblem([line('a')], [piece('a')], const []), isNull);
      expect(findCheckoutProblem([line('x')], [piece('a')], const []), contains('no longer sold'));
      expect(findCheckoutProblem([line('a', price: 900)], [piece('a')], const []), contains('now ₹1,000'));
      expect(findCheckoutProblem([line('a', qty: 6)], [piece('a')], const []), contains('Only 5'));
    });

    test('offers what is left when less is in stock', () {
      final [cut] = findStockCuts([line('a').withSizes({'S': 3, 'M': 1})], [piece('a')]);
      expect(cut.available!.sizeBreakdown, {'S': 2, 'M': 1});
      expect(cut.reason, 'Size S: you wanted 3, only 2 left.');
    });

    test('a coupon for one type only counts its pieces', () {
      const shirts = Coupon(code: 'S', discount: 10, kind: CouponKind.percentage, productType: 'Shirts');
      final products = [piece('a'), piece('b', category: 'Dresses')];
      final totals = BagTotals.of([line('a'), line('b')], shirts, products);
      expect((totals.discount, totals.total), (100, 1900));
      expect(findCoupon('s', const [shirts], [line('b')], products).problem, contains('Shirts'));
      expect(findCoupon('nope', const [shirts], const [], products).problem, 'This coupon code is not valid.');
    });

    test('reads bags of the website and of older phone apps, and writes the website\'s shape', () {
      final lines = BagLine.listFrom([
        {'productId': 'a', 'name': 'A', 'price': '₹1,299', 'qty': 2, 'selectedSize': 'L'},
        {'product': {'id': 'b', 'name': 'B', 'price': 500, 'images': ['i.jpg']}, 'quantity': 3, 'selected_size': 'S'},
        {'broken': true},
      ]);
      expect(lines.map((entry) => (entry.productId, entry.price, entry.qty)), [('a', 1299, 2), ('b', 500, 3)]);
      expect(lines.first.toJson()['price'], '₹1,299');
    });
  });

  group('catalogue', () {
    test('sizes without recorded stock are sold out, as checkout treats them', () {
      final product = Product(id: 'a', name: 'A', house: 'H', sizes: const ['S', 'M'], stockPerSize: const {'M': 1});
      expect(product.unitsOf('S'), 0);
      expect(product.firstAvailableSize, 'M');
      expect(Product(id: 'b', name: 'B', house: 'H', sizes: const ['S']).isSoldOut, isTrue);
    });

    test('merges categories that mean the same', () {
      final groups = listGroups([piece('a', category: 'Pants'), piece('b', category: 'Cargos'), piece('c')]);
      expect(groups.map((group) => (group.name, group.count)), [('Bottoms', 2), ('Shirts', 1)]);
    });

    test('understands spoken searches', () {
      final wish = SpokenWish.read("men's black shirts under 1500");
      expect((wish.gender, wish.categories.single, wish.color, wish.maxPrice), ('Men', 'Shirts', 'black', 1500.0));
      expect(wish.words, isEmpty);
    });

    test('filters and sorts without changing the original order of equals', () {
      final products = [piece('a', price: 300), piece('b', price: 100), piece('c', price: 300, gender: 'Women'), piece('d', price: 300, gender: 'Unisex')];
      expect(filterProducts(products, const ShopFilter(gender: 'Men', sort: SortBy.priceHigh)).map((entry) => entry.id), ['a', 'd', 'b']);
      expect(filterProducts(products, const ShopFilter(maxPrice: 200)).map((entry) => entry.id), ['b']);
    });

    test('price range, colours and sizes narrow the list, and any chosen colour counts', () {
      final products = [piece('a', price: 300, color: 'Navy'), piece('b', price: 900, color: 'Red'), piece('c', price: 600, color: 'Red', stock: {'32': 1})];
      List<String> found(ShopFilter filter) => [for (final product in filterProducts(products, filter)) product.id];
      expect(found(const ShopFilter(minPrice: 400, maxPrice: 700)), ['c']);
      expect(found(const ShopFilter(colors: {'navy', 'red'}, maxPrice: 600)), ['a', 'c']);
      expect(found(const ShopFilter(sizes: {'32', 'S'}, colors: {'red'})), ['b', 'c']);
      final (:tops, :bottoms) = sizesIn(products);
      expect([tops, bottoms], [['S', 'M'], ['32']]);
      expect(colorsIn(products), ['red', 'navy']);
      expect(const ShopFilter(minPrice: 400, maxPrice: 700).priceText, '₹400 to ₹700');
    });

    test('ratings count approved reviews and weigh the admin\'s starting rating', () {
      Review review(double rating, {bool isApproved = true}) => Review(id: '$rating', productId: 'a', userName: '', rating: rating, comment: '', isApproved: isApproved);
      expect(rateProduct(piece('a'), const []), isNull);
      expect(rateProduct(piece('a'), [review(4), review(1, isApproved: false)])!.score, 4);
      final weighed = rateProduct(Product(id: 'a', name: '', house: '', customRating: 5, customReviewCount: 3), [review(1)])!;
      expect((weighed.score, weighed.count), (4, 4));
    });

    test('reads the admin\'s notation for product details', () {
      final [section] = parseProductInfo('*#Fabric & Care#*\n**Soft**\n*Material : Cotton*\nnoise');
      expect((section.title, section.subtitle, section.rows.single.value), ('Fabric & Care', 'Soft', 'Cotton'));
    });
  });

  group('links', () {
    test('website addresses open the matching page of the app', () {
      const cases = {
        'https://reevibes.com/product/black-hoodie': '/product/black-hoodie',
        'https://reevibes.com/categories/men/t-shirts': '/browse?gender=Men&category=t-shirts',
        '/collections/summer-essentials': '/browse?bucketId=summer-essentials',
        '/new-arrivals': '/browse?tag=New',
        '/trending/women': '/browse?tag=Trending&gender=Women',
        '/categories?view=collections': '/collections',
        '/orders/returns': '/my-returns',
        '/account/addresses': '/addresses',
        '/checkout/black-hoodie/XL': '/?tab=bag',
        'https://reevibes.com/no-such-page': '/not-found',
        '/admin/products': '/not-found',
      };
      for (final MapEntry(:key, :value) in cases.entries) {
        expect(WebLinks.toAppPage(key), value, reason: key);
      }
      expect(WebLinks.toAppPage('https://amzn.in/d/x'), isNull);
      expect(WebLinks.toAppPage('javascript:alert(1)'), isNull);
    });

    test('a tile left on the plain catalogue opens the section it is named after', () {
      expect(WebLinks.forTile('Women', '/categories'), '/browse?gender=Women');
      expect(WebLinks.forTile('Women', '/product/x'), '/product/x');
    });
  });

  group('homepage', () {
    final now = DateTime(2026, 12, 28, 12);

    test('keeps a banner up until the end of its last day, or the exact time', () {
      expect(isWithinSchedule({'scheduleEnd': '2026-12-28'}, now), isTrue);
      expect(isWithinSchedule({'scheduleEnd': '2026-12-27'}, now), isFalse);
      expect(isWithinSchedule({'scheduleEnd': '2026-12-28', 'expiryTime': '11:00'}, now), isFalse);
      expect(isWithinSchedule({'scheduleStart': '2026-12-29'}, now), isFalse);
    });

    test('follows the admin\'s order, hides what is off and leaves out empty lines', () {
      final home = Homepage(
        layout: {
          'sectionOrder': ['newArrivals', 'hero', 'reviews', 'section-1', 'categories'],
          'hero': {'banners': [{'image': 'a.jpg'}, {'title': 'started only'}]},
          'categories': {'enabled': false, 'items': [{'name': 'Women'}]},
          'section-1': {'name': 'Hello', 'subname': 'Reevibes', 'productIds': ['b', 'missing', 'a']},
        },
        products: [piece('a'), piece('b')],
        collections: const [Collection(id: 'h', name: 'Hidden', productIds: ['a'], isHidden: true)],
        now: now,
      );
      expect(home.sections.map((section) => section.id), ['newArrivals', 'hero', 'section-1']);
      expect((home.sections[1] as HeroSection).slides.length, 1);
      final custom = home.sections.last as RailSection;
      expect((custom.title, custom.eyebrow, custom.products.map((entry) => entry.id).join()), ('Hello', 'Reevibes', 'ba'));
    });

    test('an announcement ends with its countdown', () {
      Homepage at(String end) => Homepage(
            layout: {'announcement': {'enabled': true, 'text': 'Sale', 'countdownActive': true, 'countdownEndsAt': end}},
            products: const [],
            collections: const [],
            now: now,
          );
      expect(at('2026-12-28T11:00').announcement, isNull);
      expect(at('2026-12-28T20:00').announcement!.text, 'Sale');
    });
  });
}
