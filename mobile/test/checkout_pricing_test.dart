import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';
import 'package:reevibes_app/models/address.dart';
import 'package:reevibes_app/models/product.dart';
import 'package:reevibes_app/providers/auth_provider.dart';
import 'package:reevibes_app/providers/cart_provider.dart';
import 'package:reevibes_app/providers/order_provider.dart';
import 'package:reevibes_app/repositories/order_repository.dart';
import 'package:reevibes_app/screens/checkout_screen.dart';
import 'package:reevibes_app/services/api_service.dart';
import 'package:reevibes_app/services/session_store.dart';

import 'bundled_fonts.dart';

const _refusal = 'The total of your bag has changed. Please refresh your bag and try again. Nothing was charged.';

/// The store the app talks to in these tests. Nothing leaves this process.
class _FakeStore {
  List<Map<String, dynamic>> products = [];
  List<Map<String, dynamic>> coupons = [];
  String savedCart = '';
  bool isAccountDown = false;
  http.Response Function()? orderAnswer;
  http.Response Function()? paymentAnswer;
  final Map<String, Map<String, dynamic>> sent = {};

  Future<http.Response> answer(http.Request request) async {
    final path = request.url.path;
    if (path == '/api/customers/usr-1') {
      final change = jsonDecode(request.body) as Map<String, dynamic>;
      savedCart = change['cart'] as String? ?? savedCart;
      return _json({});
    }
    if (request.method == 'POST') sent[path] = jsonDecode(request.body) as Map<String, dynamic>;
    return switch (path) {
      '/api/vendors/products' => _json(products),
      '/api/coupons' => _json(coupons),
      '/api/customers' when isAccountDown => _json({}, 503),
      '/api/customers' => _json([
          {'id': 'usr-1', 'cart': savedCart}
        ]),
      '/api/orders' when request.method == 'POST' => orderAnswer?.call() ?? _json({'id': 'ORD-1', 'total': 0}),
      '/api/create-order' => paymentAnswer?.call() ?? _json({'order_id': 'order_test'}),
      _ => _json([]),
    };
  }
}

http.Response _json(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json; charset=utf-8'});

Map<String, dynamic> _row(String id, String price, {Map<String, dynamic> extra = const {}}) =>
    {'id': id, 'name': id, 'price': price, 'house': 'Gucci', 'category': 'Dresses', ...extra};

Map<String, dynamic> _coupon(String code, num discount, String type, {Map<String, dynamic> extra = const {}}) => {
      'code': code,
      'discount': discount,
      'type': type,
      'expiryDate': 'unlimited',
      'usageLimit': 100,
      'usedCount': 0,
      'active': true,
      'productType': '',
      'brand': '',
      ...extra,
    };

final _address = Address(
  id: 'a1',
  fullName: 'Test Customer',
  phone: '0000000000',
  streetAddress: '1 Test Street',
  city: 'Mumbai',
  state: 'Maharashtra',
  zipCode: '400001',
  country: 'India',
  isDefault: true,
);

void main() {
  late _FakeStore store;

  setUpAll(() {
    bundleFonts();
    // The service keeps the client of the zone it is first used in.
    http.runWithClient(() => ApiService.instance, () => MockClient((request) => store.answer(request)));
  });

  setUp(() {
    FlutterSecureStorage.setMockInitialValues({'reevibes_session_token': 't', 'reevibes_session_user': 'usr-1'});
    store = _FakeStore();
  });

  Future<CartProvider> bagOf(Map<Map<String, dynamic>, int> pieces) async {
    store.products = pieces.keys.toList();
    final cart = CartProvider();
    await pumpEventQueue();
    for (final MapEntry(key: row, value: quantity) in pieces.entries) {
      await cart.addToCart(Product.fromJson(row), size: 'M', quantity: quantity);
    }
    return cart;
  }

  group('bag total', () {
    test('is the pieces and nothing else, as shipping is free below ₹15,000', () async {
      final cart = await bagOf({_row('a', '₹1,299'): 2, _row('b', '₹500'): 1});

      expect(cart.subtotal, 3098);
      expect(cart.discountAmount, 0);
      expect(cart.grandTotal, 3098);
    });

    test('takes a percentage coupon off and rounds it to whole rupees', () async {
      final cart = await bagOf({_row('a', '₹1,299'): 1});
      store.coupons = [_coupon('SAVE15', 15, 'percentage')];

      expect(await cart.applyCoupon(' save15 '), isNull);

      expect(cart.discountAmount, 195); // 194.85
      expect(cart.grandTotal, 1104);
    });

    test('takes a fixed coupon off, never more than the bag costs', () async {
      final cart = await bagOf({_row('a', '₹1,299'): 1});
      store.coupons = [_coupon('FLAT500', 500, 'fixed'), _coupon('FLAT5000', 5000, 'fixed')];

      await cart.applyCoupon('FLAT500');
      expect(cart.grandTotal, 799);

      await cart.applyCoupon('FLAT5000');
      expect(cart.grandTotal, 0);
    });

    test('is not lowered by a cashback coupon', () async {
      final cart = await bagOf({_row('a', '₹1,299'): 1});
      store.coupons = [_coupon('CASH', 100, 'wallet')];

      expect(await cart.applyCoupon('CASH'), isNull);
      expect(cart.grandTotal, 1299);
      expect(cart.appliedCoupon!.summary, '₹100 wallet cashback after delivery');
    });

    test('counts only the pieces of the coupon\'s product type and brand', () async {
      final cart = await bagOf({
        _row('dress', '₹1000'): 1,
        _row('shirt', '₹2000', extra: {'category': 'Men', 'type': 'Shirts'}): 1,
        _row('other', '₹4000', extra: {'house': '', 'brand': 'Prada'}): 1,
      });
      store.coupons = [
        _coupon('DRESS', 10, 'percentage', extra: {'productType': 'dresses', 'brand': 'GUCCI'}),
        _coupon('SHIRT', 10, 'percentage', extra: {'productType': 'shirts'}),
        _coupon('PRADA', 10, 'percentage', extra: {'brand': 'prada'}),
      ];

      await cart.applyCoupon('DRESS');
      expect(cart.discountAmount, 100);
      await cart.applyCoupon('SHIRT');
      expect(cart.discountAmount, 200);
      await cart.applyCoupon('PRADA');
      expect(cart.discountAmount, 400);
    });
  });

  group('coupon is refused', () {
    final refused = {
      'when it is unknown, also the old built-in codes': ('WELCOME10', <String, dynamic>{}, 'Invalid coupon code.'),
      'when inactive': ('X', {'active': false}, 'This coupon is currently inactive.'),
      'when expired': ('X', {'expiryDate': '2020-01-01'}, 'This coupon has expired.'),
      'when used up': ('X', {'usageLimit': 5, 'usedCount': 5}, 'Coupon usage limit has been reached.'),
      'when nothing in the bag fits': ('X', {'brand': 'Prada'}, 'This coupon does not apply to the items in your bag.'),
    };
    for (final MapEntry(key: name, value: (code, extra, reason)) in refused.entries) {
      test(name, () async {
        final cart = await bagOf({_row('a', '₹1000'): 1});
        store.coupons = [_coupon('X', 10, 'percentage', extra: extra)];

        expect(await cart.applyCoupon(code), reason);
        expect(cart.grandTotal, 1000);
      });
    }

    test('but works on its last day and without a limit', () async {
      final cart = await bagOf({_row('a', '₹1000'): 1});
      final today = DateTime.now().toUtc().toIso8601String().substring(0, 10);
      store.coupons = [
        _coupon('X', 10, 'percentage', extra: {'expiryDate': today, 'usageLimit': -1, 'usedCount': 9})
      ];

      expect(await cart.applyCoupon('X'), isNull);
    });
  });

  group('product price', () {
    (double, double?) priceOf(Map<String, dynamic> extra) {
      final product = Product.fromJson(_row('a', '₹1,999', extra: extra));
      return (product.price, product.originalPrice);
    }

    test('takes the discount percentage off the listed price', () {
      expect(priceOf({'discount': 15}), (1699, 1999));
    });

    test('ignores the percentage when an original price is recorded', () {
      expect(priceOf({'discount': 15, 'originalPrice': '₹2,499'}), (1999, 2499));
      expect(priceOf({'discount': 15, 'originalPrice': '₹1,500'}), (1999, null));
    });

    test('uses the percentage when the original price is empty or equal', () {
      expect(priceOf({'discount': 15, 'originalPrice': ''}), (1699, 1999));
      expect(priceOf({'discount': 15, 'originalPrice': '1999'}), (1699, 1999));
      expect(priceOf({'discount': 0}), (1999, null));
    });

    test('is not discounted twice after the bag was saved', () {
      final once = Product.fromJson(_row('a', '₹1,999', extra: {'discount': 15}));
      expect(Product.fromJson(once.toJson()).price, 1699);
    });
  });

  test('a saved bag is brought to today\'s prices and keeps its pieces', () async {
    store.products = [_row('a', '₹1000', extra: {'discount': 10})];
    store.savedCart = jsonEncode([
      {
        'id': 'c1',
        'product': {'id': 'a', 'name': 'a', 'price': 1000, 'original_price': 1111.11},
        'quantity': 2,
        'selected_size': 'L',
      }
    ]);

    final cart = CartProvider();
    await pumpEventQueue();

    expect(cart.items.single.quantity, 2);
    expect(cart.items.single.selectedSize, 'L');
    expect(cart.grandTotal, 1800);
  });

  group('a bag shared with the website', () {
    List<Map<String, dynamic>> saved() => List<Map<String, dynamic>>.from(jsonDecode(store.savedCart) as List);

    Future<CartProvider> open() async {
      final cart = CartProvider();
      await pumpEventQueue();
      return cart;
    }

    setUp(() => store.products = [_row('a', '₹1,000'), _row('b', '₹500')]);

    test('keeps the products, sizes and quantities chosen there', () async {
      store.savedCart = jsonEncode([
        {'productId': 'a', 'name': 'a', 'price': '₹1,000', 'qty': 3, 'selectedSize': 'L'},
        {
          'productId': 'b',
          'price': '₹500',
          'qty': 3,
          'selectedSize': 'Multi-Size (S: 1, M: 2)',
          'sizeBreakdown': {'S': 1, 'M': 2, 'L': 0},
        },
      ]);

      final cart = await open();

      expect(cart.items.map((item) => (item.product.id, item.selectedSize, item.quantity)),
          [('a', 'L', 3), ('b', 'S', 1), ('b', 'M', 2)]);
      expect(cart.items.map((item) => item.id).toSet(), hasLength(3));
      expect(cart.grandTotal, 4500);
    });

    test('is saved with the fields the website reads', () async {
      final cart = await open();
      await cart.addToCart(Product.fromJson(_row('a', '₹1,000')), size: 'L', quantity: 2);

      final line = saved().single;
      expect((line['productId'], line['name'], line['house'], line['price'], line['qty'], line['selectedSize']),
          ('a', 'a', 'Gucci', '₹1,000', 2, 'L'));
    });

    test('follows a quantity that the website changed in a line of the app', () async {
      await (await open()).addToCart(Product.fromJson(_row('a', '₹1,000')), size: 'L');
      store.savedCart = jsonEncode([
        {...saved().single, 'qty': 4}
      ]);

      expect((await open()).items.single.quantity, 4);
    });

    test('keeps a coupon of the product page, once', () async {
      store.savedCart = jsonEncode([
        {'productId': 'a', 'price': '₹900', 'qty': 2, 'selectedSize': 'L', 'appliedCoupon': 'TEN'}
      ]);
      store.coupons = [_coupon('TEN', 10, 'percentage')];
      final cart = await open();
      expect(cart.grandTotal, 1800);

      await cart.updateQuantity(cart.items.single.id, 3);
      expect(saved().single['price'], '₹900');
      expect(saved().single['appliedCoupon'], 'TEN');
      expect((await open()).grandTotal, 2700);

      store.coupons = [_coupon('TEN', 10, 'percentage', extra: {'active': false})];
      await cart.refresh();
      expect(cart.grandTotal, 3000);
    });

    test('is loaded when signing in, before a new piece is saved', () async {
      await SessionStore.instance.clear();
      final cart = await open();
      expect(cart.items, isEmpty);
      store.savedCart = jsonEncode([
        {'productId': 'a', 'price': '₹1,000', 'qty': 1, 'selectedSize': 'L'}
      ]);

      await SessionStore.instance.save(token: 't', userId: 'usr-1');
      cart.followSession(isSignedIn: true);
      await cart.addToCart(Product.fromJson(_row('b', '₹500')), size: 'M');

      expect(saved().map((line) => line['productId']), ['a', 'b']);
      cart.followSession(isSignedIn: false);
      expect(cart.items, isEmpty);
      expect(saved(), hasLength(2), reason: 'signing out must not empty the account');
    });

    test('is not overwritten when the account could not be read at first', () async {
      store.savedCart = jsonEncode([
        {'productId': 'a', 'price': '₹1,000', 'qty': 1, 'selectedSize': 'L'}
      ]);
      store.isAccountDown = true;
      final cart = await open();
      await cart.addToCart(Product.fromJson(_row('b', '₹500')), size: 'M');
      expect(saved(), hasLength(1));

      store.isAccountDown = false;
      await cart.updateQuantity(cart.items.single.id, 2);

      expect(saved().map((line) => (line['productId'], line['qty'])), [('b', 2), ('a', 1)]);
    });

    test('is loaded again when the app comes back to the front', () async {
      final cart = await open();
      store.savedCart = jsonEncode([
        {'productId': 'a', 'price': '₹1,000', 'qty': 1, 'selectedSize': 'L'}
      ]);

      for (final state in [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]) {
        TestWidgetsFlutterBinding.instance.handleAppLifecycleStateChanged(state);
      }
      await pumpEventQueue();

      expect(cart.itemCount, 1);
    });
  });

  test('refreshing drops a coupon that stopped working', () async {
    final cart = await bagOf({_row('a', '₹1000'): 1});
    store.coupons = [_coupon('X', 10, 'percentage')];
    await cart.applyCoupon('X');
    store.coupons = [_coupon('X', 10, 'percentage', extra: {'active': false})];

    await cart.refresh();

    expect(cart.appliedCoupon, isNull);
    expect(cart.grandTotal, 1000);
  });

  test('the order carries the coupon and the discounted total', () async {
    final cart = await bagOf({_row('a', '₹1000'): 2});
    store.coupons = [_coupon('X', 10, 'percentage')];
    await cart.applyCoupon('X');

    await OrderRepository.instance.createOrder(
      items: cart.items,
      totalAmount: cart.grandTotal,
      discountAmount: cart.discountAmount,
      shippingAddress: _address,
      paymentMethod: 'Cash on Delivery',
      couponCode: cart.appliedCoupon?.code,
    );

    final order = store.sent['/api/orders']!;
    expect(order['appliedCoupon'], 'X');
    expect(order['total'], 1800);
    final line = (jsonDecode(order['itemsJson'] as String) as List).single as Map;
    expect((line['productId'], line['qty'], line['selectedSize']), ('a', 2, 'M'));
  });

  group('checkout screen', () {
    final opened = <String>[];

    setUp(() {
      opened.clear();
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(const MethodChannel('razorpay_flutter'), (call) async {
        opened.add(call.method);
        return null;
      });
    });

    Future<CartProvider> openCheckout(WidgetTester tester) async {
      tester.view.physicalSize = const Size(1200, 3000);
      addTearDown(tester.view.reset);
      final cart = (await tester.runAsync(() async {
        final cart = await bagOf({_row('a', '₹1000'): 1});
        store.coupons = [_coupon('X', 10, 'percentage')];
        await cart.applyCoupon('X');
        return cart;
      }))!;
      await tester.pumpWidget(MultiProvider(
        providers: [
          ChangeNotifierProvider.value(value: cart),
          ChangeNotifierProvider(create: (_) => AuthProvider()),
          ChangeNotifierProvider(create: (_) => OrderProvider()),
        ],
        child: const MaterialApp(home: CheckoutScreen()),
      ));
      await tester.pump();
      return cart;
    }

    Future<void> pay(WidgetTester tester) async {
      await tester.tap(find.textContaining('PAY & PLACE ORDER'));
      for (var i = 0; i < 10; i++) {
        await tester.runAsync(pumpEventQueue);
        await tester.pump(const Duration(milliseconds: 100));
      }
    }

    testWidgets('sends the bag with an online payment and shows why the server refused it', (tester) async {
      final cart = await openCheckout(tester);
      store.paymentAnswer = () => _json({'message': _refusal}, 409);
      store.products = [_row('a', '₹1200')];

      await pay(tester);

      final payment = store.sent['/api/create-order']!;
      expect(payment['amount'], 90000);
      expect(payment['appliedCoupon'], 'X');
      expect(payment['walletAmountUsed'], 0);
      expect(jsonDecode(payment['itemsJson'] as String), hasLength(1));
      expect(find.text(_refusal), findsOneWidget);
      expect(opened, isNot(contains('open')), reason: 'the payment page must stay closed');
      expect(store.sent.containsKey('/api/orders'), isFalse);
      expect(cart.grandTotal, 1080, reason: 'the bag is refreshed, so a second try can work');
    });

    testWidgets('sends the coupon with a cash order and refreshes the bag when it is refused', (tester) async {
      final cart = await openCheckout(tester);
      store.orderAnswer = () => _json({'message': _refusal}, 409);
      store.products = [_row('a', '₹1200')];

      await tester.tap(find.textContaining('Cash on Delivery'));
      await tester.pump();
      await pay(tester);

      final order = store.sent['/api/orders']!;
      expect((order['total'], order['appliedCoupon']), (900, 'X'));
      expect(find.text(_refusal), findsOneWidget);
      expect(cart.grandTotal, 1080);
    });
  });
}
