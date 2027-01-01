import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../app/window.dart';
import '../../core/utils/format.dart';
import '../../data/models/collection.dart';
import '../../data/models/product.dart';
import '../../data/repositories/catalog.dart';
import '../../data/rules/product_groups.dart';
import '../../data/rules/shop_filter.dart';
import '../../shared/animations/reveal.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/pills.dart';
import '../../shared/widgets/product_grid.dart';
import '../../shared/widgets/product_rail.dart';
import '../../shared/widgets/skeletons.dart';
import '../../shared/widgets/states.dart';
import '../home/shop_frame.dart';
import '../home/shell.dart';
import 'filter_sheet.dart';

/// The catalogue: everything, or one category, brand, tag or collection of it.
class BrowsePage extends ConsumerStatefulWidget {
  const BrowsePage({super.key, required this.start, this.isTab = false});

  final ShopFilter start;

  /// As a tab it has the navigation of the shell around it.
  final bool isTab;

  @override
  ConsumerState<BrowsePage> createState() => _BrowsePageState();
}

class _BrowsePageState extends ConsumerState<BrowsePage> {
  static const String _all = 'All';

  late ShopFilter _filter = widget.start;
  late final TextEditingController _words = TextEditingController(text: _filter.query);
  final ScrollController _scroll = ScrollController();

  @override
  void dispose() {
    _words.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _set(ShopFilter filter) {
    setState(() => _filter = filter);
    if (_scroll.hasClients) _scroll.jumpTo(0);
  }

  void _setWords(String words) {
    if (_words.text != words) _words.text = words;
    _set(_filter.copyWith(query: words));
  }

  void _clear() {
    _words.clear();
    _set(const ShopFilter());
  }

  List<Product> _find(ShopFilter filter, Catalog catalog) => filterProducts(catalog.listed, filter, collections: catalog.collections, soldRank: catalog.sold);

  /// The pieces before sizes, colours and price, which decide what can be chosen.
  List<Product> _beforeFilters(Catalog catalog) => _find(_filter.copyWith(sizes: const {}, colors: const {}, minPrice: () => null, maxPrice: () => null, inStockOnly: false), catalog);

  ({String eyebrow, String title}) _heading(Collection? collection, SpokenWish wish) {
    final (:category, :tag, :brand, :gender) = (category: _filter.category, tag: _filter.tag ?? wish.tag, brand: _filter.brand, gender: _filter.gender ?? wish.gender);
    if (collection != null) return (eyebrow: 'Collection', title: collection.name);
    if (brand != null) return (eyebrow: 'Brand', title: _brandName(brand));
    if (tag != null) return (eyebrow: tag.eyebrow, title: tag.title);
    if (category != null) return (eyebrow: gender ?? 'Shop', title: groupName(category));
    if (gender != null) return (eyebrow: 'Shop', title: gender);
    return (eyebrow: 'Shop', title: 'All fashion');
  }

  /// A web address has the brand in small letters.
  String _brandName(String brand) {
    final known = _find(ShopFilter(brand: brand), ref.read(catalogProvider)).firstOrNull;
    return known?.house ?? brand;
  }

  @override
  Widget build(BuildContext context) {
    final catalog = ref.watch(catalogProvider);
    final refresh = ref.read(catalogProvider.notifier).refresh;
    final wish = SpokenWish.read(correctWords(_filter.query, catalog.listed));
    final collection = findCollection(catalog.collections, _filter.collection);
    final (:eyebrow, :title) = _heading(collection, wish);
    final found = _find(_filter, catalog);
    final page = SafeArea(
      bottom: false,
      child: Column(
        children: [
          _TopBar(eyebrow: eyebrow, title: title, hasBack: !widget.isTab),
          Expanded(
            child: catalog.isEmpty
                ? (catalog.problem != null && !catalog.isLoading ? Center(child: SingleChildScrollView(child: ProblemNotice(catalog.problem!, onRetry: refresh))) : const GridSkeleton())
                : _shelves(context, catalog, wish, found),
          ),
          if (!widget.isTab) const OfflineBar(),
        ],
      ),
    );
    if (widget.isTab) return page;
    return ShopFrame(current: ShopTab.shop, body: page);
  }

  /// The pieces, with the filters beside them where there is room for both.
  Widget _shelves(BuildContext context, Catalog catalog, SpokenWish wish, List<Product> found) {
    final hasPanel = context.isWide && MediaQuery.sizeOf(context).width >= FilterPanel.roomNeeded;
    final pieces = RefreshIndicator(
        onRefresh: ref.read(catalogProvider.notifier).refresh,
        child: CustomScrollView(
          controller: _scroll,
          // About two rows ahead, so their photos are there when they come into view.
          cacheExtent: 600,
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          slivers: [
            SliverToBoxAdapter(child: _controls(catalog, wish, found.length, hasPanel: hasPanel)),
            if (found.isEmpty)
              SliverToBoxAdapter(
                child: Notice(icon: Icons.search_off_rounded, title: 'Nothing matches those filters', text: 'Remove a filter, or start again with the full catalogue.', button: 'Show all pieces', onPressed: _clear),
              )
            else if ((_filter.tag ?? wish.tag) == ShopTag.newest && _filter.sort == SortBy.featured)
              for (final (:title, :products) in groupNewArrivals(found)) ...[
                SliverPadding(padding: const EdgeInsets.fromLTRB(pageMargin, 10, pageMargin, 14), sliver: SliverToBoxAdapter(child: SectionHeading(eyebrow: countOf(products.length, 'piece'), title: title))),
                SliverProductGrid(products: products, from: 'browse'),
                const SliverToBoxAdapter(child: SizedBox(height: 22)),
              ]
            else
              SliverProductGrid(products: found, from: 'browse'),
            const SliverToBoxAdapter(child: SizedBox(height: 28)),
          ],
        ),
      );
    // The list stays the same widget either way, so it keeps its place when the phone is folded.
    return Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (hasPanel)
          DecoratedBox(
            decoration: BoxDecoration(border: Border(right: BorderSide(color: context.brand.border))),
            child: SizedBox(
              width: FilterPanel.width,
              child: FilterPanel(filter: _filter, products: _beforeFilters(catalog), countOf: (filter) => _find(filter, catalog).length, onChanged: _set, isSheet: false),
            ),
          ),
        Expanded(key: const ValueKey('pieces'), child: Room(child: pieces)),
      ],
    );
  }

  Widget _controls(Catalog catalog, SpokenWish wish, int count, {required bool hasPanel}) {
    final inGender = catalog.listed.where((product) => isForGender(product, _filter.gender)).toList();
    final genders = [for (final gender in const ['Women', 'Men']) if (catalog.listed.any((product) => isForGender(product, gender))) gender];
    final groups = listGroups(inGender);
    final parts = wish.parts;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(pageMargin, 4, pageMargin, 12),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _words,
                  onChanged: _setWords,
                  textInputAction: TextInputAction.search,
                  decoration: InputDecoration(
                    hintText: 'Try “men’s shirts under 1500”',
                    isDense: true,
                    prefixIcon: Icon(Icons.search_rounded, size: 20, color: context.brand.accent),
                    suffixIcon: _filter.query.isEmpty ? null : RoundButton(icon: Icons.close_rounded, label: 'Clear search', iconSize: 18, onPressed: () => _setWords('')),
                  ),
                ),
              ),
              if (!hasPanel) const SizedBox(width: 6),
              if (!hasPanel) Badge(
                isLabelVisible: _filter.sheetCount > 0,
                label: Text('${_filter.sheetCount}'),
                backgroundColor: Gold.base,
                textColor: Gold.ink,
                offset: const Offset(-4, 4),
                child: RoundButton(
                  icon: Icons.tune_rounded,
                  label: 'Sort and filter',
                  onPressed: () {
                    FocusManager.instance.primaryFocus?.unfocus();
                    showFilters(context, filter: _filter, products: _beforeFilters(catalog), countOf: (filter) => _find(filter, catalog).length, onChanged: _set);
                  },
                ),
              ),
            ],
          ),
        ),
        if (genders.length > 1) ...[
          Pills(names: [_all, ...genders], chosen: _filter.gender ?? _all, onChosen: (name) => _set(_filter.copyWith(gender: () => name == _all ? null : name))),
          const SizedBox(height: 8),
        ],
        if (groups.length > 1)
          Pills(
            names: [_all, for (final group in groups) group.name],
            chosen: _filter.category == null ? _all : groupName(_filter.category!),
            onChosen: (name) => _set(_filter.copyWith(category: () => name == _all ? null : name)),
          ),
        Padding(
          padding: const EdgeInsets.fromLTRB(pageMargin, 6, pageMargin, 10),
          child: Wrap(
            spacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Semantics(liveRegion: true, child: Text(countOf(count, 'piece'), style: context.texts.bodySmall)),
              for (final MapEntry(key: part, value: name) in parts.entries) _Chip(name, () => _setWords(wish.without(part))),
              if (_filter.tag != null) _Chip(_filter.tag!.title, () => _set(_filter.copyWith(tag: () => null))),
              if (_filter.brand != null) _Chip(_brandName(_filter.brand!), () => _set(_filter.copyWith(brand: () => null))),
              if (_filter.collection != null) _Chip(findCollection(catalog.collections, _filter.collection)?.name ?? 'Collection', () => _set(_filter.copyWith(collection: () => null))),
              if (_filter.sizes.isNotEmpty) _Chip('Size ${_filter.sizes.join(', ')}', () => _set(_filter.copyWith(sizes: const {}))),
              for (final color in _filter.colors) _Chip('${color[0].toUpperCase()}${color.substring(1)}', () => _set(_filter.copyWith(colors: _filter.colors.difference({color})))),
              if (_filter.priceText != null) _Chip(_filter.priceText!, () => _set(_filter.copyWith(minPrice: () => null, maxPrice: () => null))),
              if (_filter.inStockOnly) _Chip('In stock only', () => _set(_filter.copyWith(inStockOnly: false))),
              if (_filter.sort != SortBy.featured) _Chip(_filter.sort.label, () => _set(_filter.copyWith(sort: SortBy.featured))),
            ],
          ),
        ),
      ],
    );
  }
}

class _TopBar extends StatelessWidget {
  const _TopBar({required this.eyebrow, required this.title, required this.hasBack});

  final String eyebrow;
  final String title;
  final bool hasBack;

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.fromLTRB(hasBack ? 6 : pageMargin, 10, pageMargin, 8),
        child: Row(
          children: [
            if (hasBack) RoundButton(icon: Icons.arrow_back_rounded, label: 'Back', onPressed: context.leavePage),
            const SizedBox(width: 4),
            Expanded(
              child: Reveal(
                key: ValueKey(title),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(eyebrow.toUpperCase(), style: context.texts.labelSmall?.copyWith(fontSize: 10, color: context.brand.accent, letterSpacing: 1.6, fontWeight: FontWeight.w400)),
                    Semantics(header: true, child: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.headlineSmall)),
                  ],
                ),
              ),
            ),
          ],
        ),
      );
}

class _Chip extends StatelessWidget {
  const _Chip(this.name, this.onRemove);

  final String name;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) => InputChip(
        label: Text(name),
        labelStyle: context.texts.labelSmall?.copyWith(color: context.brand.accent),
        backgroundColor: Gold.base.withValues(alpha: .1),
        side: BorderSide(color: Gold.base.withValues(alpha: .4)),
        shape: const StadiumBorder(),
        deleteIcon: const Icon(Icons.close_rounded, size: 15),
        deleteIconColor: context.brand.accent,
        deleteButtonTooltipMessage: 'Remove $name',
        onDeleted: onRemove,
      );
}
