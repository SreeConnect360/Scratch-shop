import 'package:flutter_test/flutter_test.dart';
import 'package:reevibes_app/services/shop_bridge.dart';

void main() {
  late List<String> scripts;
  ShopBridge bridge(Map<String, ShopRequestHandler> handlers) =>
      ShopBridge(handlers: handlers, runInPage: (script) async => scripts.add(script));

  setUp(() => scripts = []);

  test('answers a request with its number', () async {
    await bridge({'googleSignIn': (_) async => 'proof'}).receive('{"id":7,"name":"googleSignIn","input":null}');
    expect(scripts, ['window.__reevibesAnswer?.(7, null, "proof")']);
  });

  test('passes the input on and keeps quotes from breaking the script', () async {
    await bridge({'echo': (input) async => input}).receive(r'{"id":1,"name":"echo","input":"a\"); alert(1); (\""}');
    expect(scripts.single, r'window.__reevibesAnswer?.(1, null, "a\"); alert(1); (\"")');
  });

  test('tells the page about a problem, without technical details', () async {
    final broken = bridge({
      'known': (_) async => throw const ShopProblem('No account'),
      'unknown': (_) async => throw Exception('secret detail'),
    });
    await broken.receive('{"id":1,"name":"known"}');
    await broken.receive('{"id":2,"name":"unknown"}');
    expect(scripts.first, contains('"No account"'));
    expect(scripts.last, contains('Something went wrong'));
    expect(scripts.last, isNot(contains('secret')));
  });

  test('ignores what it does not know and what needs no answer', () async {
    final quiet = bridge({'tap': (_) async => null});
    for (final message in ['not json', '[]', '{"id":1,"name":"other"}', '{"id":0,"name":"tap"}', '{"id":"x","name":"tap"}']) {
      await quiet.receive(message);
    }
    expect(scripts, isEmpty);
  });
}
