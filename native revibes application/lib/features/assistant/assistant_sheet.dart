import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../core/errors/app_problem.dart';
import '../../core/utils/json.dart';
import '../../data/models/product.dart';
import '../../data/repositories/catalog.dart';
import '../../data/repositories/providers.dart';
import '../../data/repositories/session.dart';
import '../../data/rules/shop_filter.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/product_rail.dart';
import '../../shared/widgets/product_card.dart';

/// Where a question leads. The assistant shows the way; it changes nothing by itself.
const Map<String, ({String label, String page})> _pages = {
  'CART': (label: 'Open my bag', page: '/?tab=bag'),
  'CHECKOUT': (label: 'Open my bag', page: '/?tab=bag'),
  'WISHLIST': (label: 'Open my wishlist', page: '/wishlist'),
  'ORDER': (label: 'Open my orders', page: '/orders'),
  'RETURN': (label: 'Open my returns', page: '/my-returns'),
  'REFUND': (label: 'Open my returns', page: '/my-returns'),
  'ADDRESS': (label: 'Open my addresses', page: '/addresses'),
  'WALLET': (label: 'Open my wallet', page: '/coupons'),
  'COUPON': (label: 'See the coupons', page: '/coupons'),
  'NOTIFICATION': (label: 'Open notifications', page: '/notifications'),
  'PROFILE': (label: 'Open my details', page: '/profile'),
  'ACCOUNT': (label: 'Open my details', page: '/profile'),
};

class _Line {
  const _Line(this.text, {this.isMine = false, this.products = const [], this.page});

  final String text;
  final bool isMine;
  final List<Product> products;
  final ({String label, String page})? page;
}

class AssistantSheet extends ConsumerStatefulWidget {
  const AssistantSheet({super.key});

  @override
  ConsumerState<AssistantSheet> createState() => _AssistantSheetState();
}

class _AssistantSheetState extends ConsumerState<AssistantSheet> {
  static const int _mostPieces = 8;
  static const List<String> _suggestions = ['Show trending products', 'Show my wishlist', 'Show my orders', 'Show available coupons'];

  final TextEditingController _words = TextEditingController();
  final String _talk = 'app-${DateTime.now().microsecondsSinceEpoch}';
  List<_Line> _lines = const [_Line('Hello! Tell me what you are looking for, or ask about your bag, wishlist or orders.')];
  bool _isBusy = false;

  @override
  void dispose() {
    _words.dispose();
    super.dispose();
  }

  Future<void> _ask(String question) async {
    final text = question.trim();
    if (text.isEmpty || _isBusy) return;
    _words.clear();
    setState(() {
      _lines = [..._lines, _Line(text, isMine: true)];
      _isBusy = true;
    });
    _Line answer;
    try {
      final reply = Read.map(await ref.read(apiProvider).post('/api/ai/chat', {'message': text, 'userId': ref.read(sessionProvider)?.userId ?? 'guest', 'sessionId': _talk}));
      final intent = Read.text(reply['intent']);
      final page = _pages.entries.where((entry) => intent.contains(entry.key)).firstOrNull?.value;
      answer = _Line(Read.text(reply['reply'], 'Here is what I found.'), page: page, products: page == null ? _piecesFor(text) : const []);
    } on AppProblem catch (problem) {
      answer = _Line(problem.message);
    }
    if (!mounted) return;
    setState(() {
      _lines = [..._lines, answer];
      _isBusy = false;
    });
  }

  List<Product> _piecesFor(String text) {
    final catalog = ref.read(catalogProvider);
    return filterProducts(catalog.listed, ShopFilter(query: text), soldRank: catalog.sold).take(_mostPieces).toList();
  }

  @override
  Widget build(BuildContext context) {
    final brand = context.brand;
    return Column(
      children: [
        Text('Shopping assistant', style: context.texts.titleLarge),
        const SizedBox(height: 10),
        Expanded(
          child: ListView(
            reverse: true,
            padding: const EdgeInsets.symmetric(vertical: 12),
            children: [
              if (_isBusy) Padding(padding: const EdgeInsets.all(pageMargin), child: Text('Thinking...', style: context.texts.bodySmall)),
              for (final line in _lines.reversed)
                Column(
                  crossAxisAlignment: line.isMine ? CrossAxisAlignment.end : CrossAxisAlignment.start,
                  children: [
                    Container(
                      margin: const EdgeInsets.fromLTRB(pageMargin, 0, pageMargin, 10),
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * .8),
                      decoration: BoxDecoration(color: line.isMine ? Gold.base : brand.surface, borderRadius: BorderRadius.circular(16)),
                      child: Text(line.text, style: context.texts.bodyMedium?.copyWith(color: line.isMine ? Gold.ink : null)),
                    ),
                    if (line.page != null)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(pageMargin, 0, pageMargin, 12),
                        child: LineButton(
                          label: line.page!.label,
                          isCompact: true,
                          onPressed: () {
                            final page = Navigator.of(context)..pop();
                            page.context.openPage(line.page!.page);
                          },
                        ),
                      ),
                    if (line.products.isNotEmpty)
                      Padding(padding: const EdgeInsets.only(bottom: 12), child: SideLine(count: line.products.length, itemBuilder: (_, index) => ProductCard(line.products[index], from: 'assistant'))),
                  ],
                ),
            ],
          ),
        ),
        if (_lines.length == 1)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: pageMargin),
            child: Row(children: [for (final text in _suggestions) Padding(padding: const EdgeInsets.only(right: 8), child: LineButton(label: text, isCompact: true, onPressed: () => _ask(text)))]),
          ),
        Padding(
          padding: EdgeInsets.fromLTRB(pageMargin, 10, 8, 12 + MediaQuery.viewInsetsOf(context).bottom),
          child: Row(
            children: [
              Expanded(child: TextField(controller: _words, maxLength: 300, textInputAction: TextInputAction.send, onSubmitted: _ask, decoration: const InputDecoration(hintText: 'Ask something', counterText: ''))),
              RoundButton(icon: Icons.send_rounded, label: 'Send', ink: brand.accent, onPressed: _isBusy ? null : () => _ask(_words.text)),
            ],
          ),
        ),
      ],
    );
  }
}
