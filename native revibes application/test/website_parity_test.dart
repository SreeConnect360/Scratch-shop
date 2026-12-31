import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:reevibes_native/core/utils/json.dart';
import 'package:reevibes_native/data/models/address.dart';
import 'package:reevibes_native/data/models/coupon.dart';
import 'package:reevibes_native/data/models/product.dart';
import 'package:reevibes_native/data/rules/product_groups.dart';
import 'package:reevibes_native/data/rules/shop_filter.dart';
import 'package:reevibes_native/data/rules/size_chart.dart';
import 'package:reevibes_native/data/rules/size_fit.dart';
import 'package:reevibes_native/data/rules/slug.dart';
import 'package:reevibes_native/features/products/related.dart';

/// The fixture holds what the website's own code answered. The app has to answer the same.
void main() {
  final answers = Read.map(File('test/fixtures/website_answers.json').readAsStringSync());
  double number(Object? value) => (value as num).toDouble();

  test('prices match the website', () {
    for (final entry in Read.maps(answers['pricing'])) {
      final [price, original, discount] = (entry['in'] as List).map(number).toList();
      final expected = Read.map(entry['out']);
      final pricing = Pricing.from(price: price, originalPrice: original, discount: discount);
      expect(pricing.text, expected['price'], reason: '$entry');
      expect(pricing.originalText, expected['originalPrice'], reason: '$entry');
      expect(pricing.percentOff, expected['percentOff'], reason: '$entry');
    }
  });

  test('quick offers and searches answer as on the website', () {
    for (final entry in Read.maps(answers['offers'])) {
      final expected = Read.map(entry['out']);
      final pricing = Product.fromRow(Read.map(entry['in'])).pricing;
      expect((pricing.text, pricing.originalText, pricing.percentOff), (expected['price'], expected['originalPrice'], expected['percentOff']), reason: '$entry');
    }
    final search = Read.map(answers['search']);
    final products = [for (final row in Read.maps(search['products'])) Product.fromRow(row)];
    for (final entry in Read.maps(search['answers'])) {
      final found = searchProducts(products, entry['in'] as String);
      final expected = Read.map(entry['out']);
      expect([for (final product in found.exact) product.id], expected['exact'], reason: '${entry['in']}');
      expect([for (final product in found.near) product.id], expected['near'], reason: '${entry['in']}');
      expect(found.corrected, expected['corrected'], reason: '${entry['in']}');
    }
  });

  test('the rows under a product hold the same pieces as on the website', () {
    final rail = Read.map(answers['suggestions']);
    final products = [for (final row in Read.maps(rail['products'])) Product.fromRow(row)];
    for (final entry in Read.maps(rail['answers'])) {
      final index = entry['in'] as int;
      final rows = suggestionsFor(index < 0 ? null : products[index], products);
      expect([for (final row in rows) {'title': row.title, 'ids': [for (final product in row.products) product.id]}], entry['out'], reason: 'product $index');
    }
  });

  test('category names, web names and coupons match the website', () {
    for (final entry in Read.maps(answers['groups'])) {
      expect(groupName(entry['in'] as String), entry['out']);
    }
    for (final entry in Read.maps(answers['slugs'])) {
      expect(slugify(entry['in'] as String), entry['out']);
    }
    for (final entry in Read.maps(answers['coupons'])) {
      final [kind as String, discount, amount] = entry['in'] as List;
      final coupon = Coupon(code: 'X', discount: number(discount), kind: CouponKind.values.byName(kind));
      expect(coupon.discountOn(number(amount)), number(entry['out']), reason: '$entry');
    }
  });

  test('size charts and size advice match the website', () {
    var compared = 0;
    for (final entry in Read.maps(answers['sizes'])) {
      final piece = Read.map(entry['piece']);
      final product = Product(
        id: 'p',
        name: 'p',
        house: 'h',
        category: piece['category'] as String,
        type: piece['type'] as String,
        gender: piece['gender'] as String,
        sizes: Read.texts(piece['sizes']),
      );
      final chart = sizeChartOf(product);
      final expectedChart = Read.maps(entry['chart']);
      expect(chart.map((row) => row.size), expectedChart.map((row) => row['size']));
      for (final (index, row) in chart.indexed) {
        for (final MapEntry(key: area, value: (low, high)) in row.ranges.entries) {
          expect([low, high], (expectedChart[index][area.name] as List).map(number), reason: '${row.size} ${area.name}');
        }
      }
      for (final asked in Read.maps(entry['advice'])) {
        final saved = Read.map(asked['body']);
        final body = Body.fromJson({...saved, 'department': (saved['department'] as String).toLowerCase()})!;
        final advice = adviseSize(chart, wearOf(product), body);
        final expected = Read.map(asked['out']);
        if (expected.isEmpty) {
          expect(advice, isNull);
          continue;
        }
        expect(advice!.best.size, Read.map(expected['best'])['size'], reason: '$saved');
        expect(advice.explanation, expected['explanation'], reason: '$saved');
        expect(advice.position, closeTo(number(expected['position']), 1e-9));
        for (final (index, fit) in Read.maps(expected['fits']).indexed) {
          expect(advice.fits[index].match, fit['match'], reason: '$saved ${fit['size']}');
          expect(advice.fits[index].areas.map((area) => area.word), Read.maps(fit['areas']).map((area) => area['word']));
        }
        compared++;
      }
    }
    expect(compared, greaterThan(500));
  });

  test('addresses are read and saved as the website does', () {
    for (final entry in Read.maps(answers['addresses'])) {
      final address = Address.read(entry['in'], ownerName: 'Asha Rao', ownerPhone: '9876543210');
      final expected = Read.map(entry['out']);
      expect(
        {'name': address.name, 'phone': address.phone, 'street': address.street, 'city': address.city, 'district': address.district, 'state': address.state, 'pincode': address.pincode},
        expected,
        reason: '${entry['in']}',
      );
      expect(jsonDecode(address.write()), jsonDecode(entry['written'] as String));
    }
  });
}
