import 'package:flutter_test/flutter_test.dart';
import 'package:reevibes_native/data/rules/regions.dart';

void main() {
  test('phone numbers are split however they were saved', () {
    expect(splitPhone('+91 9876543210'), (code: '+91', number: '9876543210'));
    expect(splitPhone('+971501234567'), (code: '+971', number: '501234567'));
    expect(splitPhone('919876543210'), (code: '+91', number: '9876543210'));
    expect(splitPhone('09876543210'), (code: '+91', number: '9876543210'));
    expect(splitPhone(''), (code: '+91', number: ''));
  });

  test('every code knows how long its numbers are', () {
    expect((digitsOf('+91'), digitsOf('+65'), digitsOf('+000')), (10, 8, 10));
  });
}
