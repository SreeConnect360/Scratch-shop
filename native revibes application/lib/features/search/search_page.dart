import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../core/utils/format.dart';
import '../../data/models/product.dart';
import '../../data/repositories/catalog.dart';
import '../../data/repositories/preferences.dart';
import '../../data/rules/product_groups.dart';
import '../../data/rules/shop_filter.dart';
import '../home/shop_frame.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/photo.dart';
import '../../shared/widgets/product_grid.dart';
import '../../shared/widgets/product_rail.dart';
import '../../shared/widgets/states.dart';
import '../categories/filter_sheet.dart';

/// Search as you type. Understands words like "black hoodie under 2000".
class SearchPage extends ConsumerStatefulWidget {
  const SearchPage({super.key});

  @override
  ConsumerState<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends ConsumerState<SearchPage> {
  static const int _mostSuggestions = 6;
  static const int _mostTrending = 8;
  static const int _enough = 6;
  static const int _mostNear = 12;

  final TextEditingController _words = TextEditingController();
  String _query = '';

  /// After pressing search the pieces take the whole page; while typing, suggestions come first.
  bool _isSent = false;

  /// Order, sizes, colours and price, chosen here without leaving the page.
  ShopFilter _choices = const ShopFilter();

  @override
  void dispose() {
    _words.dispose();
    super.dispose();
  }

  void _search(String words) {
    final clean = words.trim();
    if (clean.isEmpty) return;
    _words.text = clean;
    ref.read(recentSearchesProvider.notifier).add(clean);
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _query = clean;
      _isSent = true;
      _choices = const ShopFilter();
    });
  }

  /// Names and brands that start with or contain what was typed.
  List<String> _suggest(List<Product> products) {
    final typed = _query.trim().toLowerCase();
    final names = {for (final product in products) product.name, for (final product in products) product.house, for (final group in listGroups(products)) group.name};
    final fitting = names.where((name) => name.toLowerCase().contains(typed) && name.toLowerCase() != typed).toList();
    int rank(String name) => name.toLowerCase().startsWith(typed) ? 0 : 1;
    final indexed = fitting.indexed.toList()..sort((a, b) => rank(a.$2) != rank(b.$2) ? rank(a.$2).compareTo(rank(b.$2)) : a.$1.compareTo(b.$1));
    return [for (final (_, name) in indexed.take(_mostSuggestions)) name];
  }

  @override
  Widget build(BuildContext context) {
    final catalog = ref.watch(catalogProvider);
    final isTyping = _query.trim().isNotEmpty;
    return ShopFrame(
      hasBar: false,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(6, 8, pageMargin, 8),
              child: Row(
                children: [
                  RoundButton(icon: Icons.arrow_back_rounded, label: 'Back', onPressed: context.leavePage),
                  Expanded(
                    child: TextField(
                      controller: _words,
                      autofocus: true,
                      textInputAction: TextInputAction.search,
                      onChanged: (words) => setState(() {
                        _query = words;
                        _isSent = false;
                      }),
                      onSubmitted: _search,
                      decoration: InputDecoration(
                        hintText: 'Search clothes, brands, colours',
                        prefixIcon: Icon(Icons.search_rounded, size: 20, color: context.brand.accent),
                        suffixIcon: !isTyping
                            ? null
                            : RoundButton(
                                icon: Icons.close_rounded,
                                label: 'Clear search',
                                iconSize: 18,
                                onPressed: () => setState(() {
                                  _words.clear();
                                  _query = '';
                                  _isSent = false;
                                }),
                              ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: catalog.isEmpty && catalog.problem != null
                  ? Center(child: SingleChildScrollView(child: ProblemNotice(catalog.problem!, onRetry: ref.read(catalogProvider.notifier).refresh)))
                  : (isTyping ? _found(catalog) : _start(catalog)),
            ),
            const OfflineBar(),
          ],
        ),
      ),
    );
  }

  Widget _found(Catalog catalog) {
    final result = searchProducts(catalog.listed, _query);
    List<Product> choose(ShopFilter choices) => filterProducts(result.exact, choices, soldRank: catalog.sold);
    final found = choose(_choices);
    final near = found.length >= _enough || _choices.sheetCount > 0 ? const <Product>[] : result.near.take(_mostNear).toList();
    final suggestions = _isSent ? const <String>[] : _suggest(catalog.listed);
    return CustomScrollView(
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      slivers: [
        SliverList.list(children: [
          for (final name in suggestions)
            ListTile(
              dense: true,
              leading: Icon(Icons.north_west_rounded, size: 17, color: context.brand.muted),
              title: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.bodyMedium),
              onTap: () => _search(name),
            ),
          if (result.corrected != null) Padding(padding: const EdgeInsets.fromLTRB(pageMargin, 8, pageMargin, 0), child: Text('Showing results for “${result.corrected}”', style: context.texts.bodyMedium)),
          if (found.isEmpty && _choices.sheetCount > 0)
            Notice(icon: Icons.search_off_rounded, title: 'Nothing matches those filters', text: 'Remove a filter to see more pieces.', button: 'Clear filters', onPressed: () => setState(() => _choices = const ShopFilter()))
          else if (found.isEmpty && near.isEmpty && suggestions.isEmpty)
            Notice(
              icon: Icons.search_off_rounded,
              title: 'Nothing found for “${_query.trim()}”',
              text: 'Try fewer or other words, or look around the shop.',
              button: 'Browse all pieces',
              onPressed: () => context.openPage('/browse'),
            )
          else if (found.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(pageMargin, 8, 6, 8),
              child: Row(
                children: [
                  Expanded(child: Semantics(liveRegion: true, child: Text(countOf(found.length, 'piece'), style: context.texts.bodySmall))),
                  TextLink(
                    label: _choices.sheetCount == 0 ? 'Sort and filter' : 'Sort and filter (${_choices.sheetCount})',
                    icon: Icons.tune_rounded,
                    onPressed: () {
                      FocusManager.instance.primaryFocus?.unfocus();
                      showFilters(context, filter: _choices, products: result.exact, countOf: (choices) => choose(choices).length, onChanged: (choices) => setState(() => _choices = choices));
                    },
                  ),
                ],
              ),
            ),
        ]),
        SliverProductGrid(products: found, from: 'search'),
        if (near.isNotEmpty) ...[
          SliverPadding(
            padding: EdgeInsets.fromLTRB(pageMargin, found.isEmpty ? 8 : 26, pageMargin, 12),
            sliver: SliverToBoxAdapter(child: Text(found.isEmpty ? 'Close to your search' : 'Also close to your search', style: context.texts.titleMedium)),
          ),
          SliverProductGrid(products: near, from: 'search-near'),
        ],
        const SliverToBoxAdapter(child: SizedBox(height: 24)),
      ],
    );
  }

  Widget _start(Catalog catalog) {
    final recent = ref.watch(recentSearchesProvider);
    final groups = listGroups(catalog.listed);
    final wanted = filterProducts(catalog.listed, const ShopFilter(tag: ShopTag.trending), soldRank: catalog.sold).take(_mostTrending).toList();
    return ListView(
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: const EdgeInsets.only(top: 8, bottom: 28),
      children: [
        if (recent.isNotEmpty) ...[
          _title('Your last searches'),
          for (final words in recent)
            ListTile(
              dense: true,
              leading: Icon(Icons.history_rounded, size: 19, color: context.brand.muted),
              title: Text(words, style: context.texts.bodyMedium),
              trailing: RoundButton(icon: Icons.close_rounded, label: 'Forget $words', iconSize: 16, onPressed: () => ref.read(recentSearchesProvider.notifier).remove(words)),
              onTap: () => _search(words),
            ),
          const SizedBox(height: 14),
        ],
        if (groups.isNotEmpty) ...[
          _title('Categories'),
          SizedBox(
            height: 112,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.fromLTRB(pageMargin, 10, pageMargin, 0),
              itemCount: groups.length,
              separatorBuilder: (_, _) => const SizedBox(width: 14),
              itemBuilder: (_, index) {
                final name = groups[index].name;
                final photo = catalog.listed.firstWhere((product) => groupsOf(product).contains(name)).image;
                return Semantics(
                  button: true,
                  child: GestureDetector(
                    onTap: () => context.openPage('/browse?category=${Uri.encodeQueryComponent(name)}'),
                    child: Column(
                      children: [
                        ClipOval(child: SizedBox.square(dimension: 68, child: Photo(photo))),
                        const SizedBox(height: 6),
                        Text(name, style: context.texts.labelSmall),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
          const SizedBox(height: 18),
        ],
        if (wanted.isNotEmpty) ProductRail(eyebrow: 'What shoppers want now', title: 'Trending', products: wanted, from: 'search-start'),
      ],
    );
  }

  Widget _title(String text) => Padding(padding: const EdgeInsets.symmetric(horizontal: pageMargin), child: Text(text, style: context.texts.titleSmall));
}
