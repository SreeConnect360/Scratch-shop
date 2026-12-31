import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';
import '../../data/models/product.dart';
import 'product_card.dart';

const double _gap = 10;
const double _photoShape = 5 / 4;
const double _textHeight = 66;

/// Three pieces beside each other on phones, as on the website; more on tablets. Two on very narrow screens.
SliverGridDelegate productGridOf(BuildContext context) {
  final width = MediaQuery.sizeOf(context).width;
  final columns = width < 330 ? 2 : (width < 600 ? 3 : (width / 190).floor());
  final card = (width - pageMargin * 2 - _gap * (columns - 1)) / columns;
  final text = MediaQuery.textScalerOf(context).scale(_textHeight);
  return SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: columns, crossAxisSpacing: _gap, mainAxisSpacing: 14, mainAxisExtent: card * _photoShape + text);
}

/// Cards are built as they come into view, however long the list is.
class SliverProductGrid extends StatelessWidget {
  const SliverProductGrid({super.key, required this.products, this.from = 'grid'});

  final List<Product> products;

  /// Names the page, so a photo knows which card it flies back to.
  final String from;

  @override
  Widget build(BuildContext context) => SliverPadding(
        padding: const EdgeInsets.symmetric(horizontal: pageMargin),
        sliver: SliverGrid.builder(
          gridDelegate: productGridOf(context),
          itemCount: products.length,
          itemBuilder: (_, index) => ProductCard(products[index], key: ValueKey(products[index].id), from: from),
        ),
      );
}
