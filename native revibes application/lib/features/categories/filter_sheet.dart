import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';
import '../../app/window.dart';
import '../../core/utils/format.dart';
import '../../data/models/product.dart';
import '../../data/rules/shop_filter.dart';
import '../../shared/widgets/buttons.dart';
import 'price_range.dart';

/// Order, sizes, colours and price. The page behind it changes with every tap, and the sheet stays until it is closed.
Future<void> showFilters(
  BuildContext context, {
  required ShopFilter filter,
  required List<Product> products,
  required int Function(ShopFilter filter) countOf,
  required ValueChanged<ShopFilter> onChanged,
}) =>
    showModalBottomSheet<void>(
      context: context,
      anchorPoint: handSide,
      isScrollControlled: true,
      useSafeArea: true,
      barrierColor: Colors.black38,
      builder: (_) => FilterPanel(filter: filter, products: products, countOf: countOf, onChanged: onChanged),
    );

class FilterPanel extends StatefulWidget {
  const FilterPanel({super.key, required this.filter, required this.products, required this.countOf, required this.onChanged, this.isSheet = true});

  /// Room for it, and for at least three pieces in a row beside it.
  static const double width = 272;
  static const double roomNeeded = 880;

  final ShopFilter filter;

  /// The pieces before these filters, which decide what can be chosen.
  final List<Product> products;
  final int Function(ShopFilter filter) countOf;
  final ValueChanged<ShopFilter> onChanged;

  /// A column beside the pieces has nothing to close.
  final bool isSheet;

  @override
  State<FilterPanel> createState() => _FilterPanelState();
}

class _FilterPanelState extends State<FilterPanel> {
  late ShopFilter _filter = widget.filter;
  late ({List<String> tops, List<String> bottoms}) _sizes;
  late List<String> _colors;
  late List<double> _prices;

  @override
  void initState() {
    super.initState();
    _readChoices();
  }

  @override
  void didUpdateWidget(FilterPanel old) {
    super.didUpdateWidget(old);
    // Beside the pieces, the filters also change through the words, the pills and the chips.
    _filter = widget.filter;
    _readChoices();
  }

  void _readChoices() {
    _sizes = sizesIn(widget.products);
    _colors = colorsIn(widget.products);
    _prices = [for (final product in widget.products) product.pricing.value]..sort();
  }

  void _set(ShopFilter filter) {
    setState(() => _filter = filter);
    widget.onChanged(filter);
  }

  static Set<String> _toggled(Set<String> chosen, String entry) => chosen.contains(entry) ? chosen.difference({entry}) : {...chosen, entry};

  void _clear() => _set(_filter.copyWith(sizes: const {}, colors: const {}, minPrice: () => null, maxPrice: () => null, inStockOnly: false, sort: SortBy.featured));

  @override
  Widget build(BuildContext context) {
    final count = widget.countOf(_filter);
    final hasSizes = _sizes.tops.length + _sizes.bottoms.length > 1;
    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: widget.isSheet ? MediaQuery.sizeOf(context).height * .82 : double.infinity),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 12, 4),
            child: Row(
              children: [
                Expanded(child: Text('Sort and filter', style: context.texts.titleLarge)),
                TextLink(label: 'Clear', onPressed: _filter.sheetCount == 0 ? null : _clear),
              ],
            ),
          ),
          Flexible(
            child: SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(20, 0, 20, 12 + MediaQuery.viewInsetsOf(context).bottom),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _Group('Order', [for (final sort in SortBy.values) _Choice(sort.label, isOn: _filter.sort == sort, onTap: () => _set(_filter.copyWith(sort: sort)))]),
                  if (hasSizes && _sizes.tops.isNotEmpty) _sizeGroup(_sizes.bottoms.isEmpty ? 'Size' : 'Tops and dresses', _sizes.tops),
                  if (hasSizes && _sizes.bottoms.isNotEmpty) _sizeGroup('Pants and jeans', _sizes.bottoms),
                  if (_colors.length > 1)
                    _Folded(
                      title: 'Colour',
                      entries: _colors,
                      chosen: _filter.colors,
                      shownAs: (color) => '${color[0].toUpperCase()}${color.substring(1)}',
                      onToggle: (color) => _set(_filter.copyWith(colors: _toggled(_filter.colors, color))),
                    ),
                  if (_prices.length > 1 && _prices.last > _prices.first)
                    PriceRange(
                      lowest: _prices.first,
                      highest: _prices.last,
                      min: _filter.minPrice,
                      max: _filter.maxPrice,
                      onChanged: (min, max) => _set(_filter.copyWith(minPrice: () => min, maxPrice: () => max)),
                    ),
                  if (widget.products.any((product) => product.isSoldOut))
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text('In stock only', style: context.texts.titleSmall),
                      value: _filter.inStockOnly,
                      activeTrackColor: Gold.base,
                      onChanged: (isOn) => _set(_filter.copyWith(inStockOnly: isOn)),
                    ),
                ],
              ),
            ),
          ),
          if (widget.isSheet) SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 14),
              child: GoldButton(label: count == 0 ? 'Nothing matches' : 'Show ${countOf(count, 'piece')}', isWide: true, onPressed: () => Navigator.pop(context)),
            ),
          ),
        ],
      ),
    );
  }

  Widget _sizeGroup(String title, List<String> sizes) =>
      _Folded(title: title, entries: sizes, chosen: _filter.sizes, onToggle: (size) => _set(_filter.copyWith(sizes: _toggled(_filter.sizes, size))));
}

/// The first few, and the rest when they are asked for. A chosen one never hides.
class _Folded extends StatefulWidget {
  const _Folded({required this.title, required this.entries, required this.chosen, required this.onToggle, this.shownAs});

  static const int _first = 5;

  final String title;
  final List<String> entries;
  final Set<String> chosen;
  final ValueChanged<String> onToggle;
  final String Function(String entry)? shownAs;

  @override
  State<_Folded> createState() => _FoldedState();
}

class _FoldedState extends State<_Folded> {
  bool _isOpen = false;

  @override
  Widget build(BuildContext context) => _Group(widget.title, [
        for (final (index, entry) in widget.entries.indexed)
          if (_isOpen || index < _Folded._first || widget.chosen.contains(entry))
            _Choice(widget.shownAs?.call(entry) ?? entry, isOn: widget.chosen.contains(entry), onTap: () => widget.onToggle(entry)),
        if (widget.entries.length > _Folded._first) TextLink(label: _isOpen ? 'Show less' : 'Show more', onPressed: () => setState(() => _isOpen = !_isOpen)),
      ]);
}

class _Group extends StatelessWidget {
  const _Group(this.title, this.choices);

  final String title;
  final List<Widget> choices;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: context.texts.titleSmall),
            const SizedBox(height: 6),
            Wrap(spacing: 8, runSpacing: 2, crossAxisAlignment: WrapCrossAlignment.center, children: choices),
          ],
        ),
      );
}

class _Choice extends StatelessWidget {
  const _Choice(this.name, {required this.isOn, required this.onTap});

  final String name;
  final bool isOn;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => ChoiceChip(
        label: Text(name),
        selected: isOn,
        showCheckmark: false,
        shape: const StadiumBorder(),
        backgroundColor: context.brand.card,
        selectedColor: Gold.base,
        labelStyle: context.texts.labelMedium?.copyWith(color: isOn ? Gold.ink : null),
        side: BorderSide(color: isOn ? Gold.base : context.brand.ink.withValues(alpha: .14)),
        onSelected: (_) => onTap(),
      );
}
