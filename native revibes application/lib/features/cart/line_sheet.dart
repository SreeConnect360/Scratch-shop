import 'package:flutter/material.dart';

import '../../data/models/bag_line.dart';
import '../../data/models/product.dart';
import '../../shared/animations/reveal.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../products/purchase.dart';
import '../products/size_chooser.dart';

/// Another size or number of a piece that is already in the bag. Answers the changed line.
Future<BagLine?> showLineSheet(BuildContext context, BagLine line, Product product) => showFormSheet<BagLine>(context, _LineSheet(line, product));

class _LineSheet extends StatefulWidget {
  const _LineSheet(this.line, this.product);

  final BagLine line;
  final Product product;

  @override
  State<_LineSheet> createState() => _LineSheetState();
}

class _LineSheetState extends State<_LineSheet> {
  late SizeChoice _choice = widget.line.isMultiSize
      ? SizeChoice(size: widget.product.firstAvailableSize, several: widget.line.sizeBreakdown)
      : SizeChoice(size: widget.line.selectedSize, qty: widget.line.qty);
  int _shakes = 0;

  @override
  Widget build(BuildContext context) => FormSheet(
        title: widget.line.name,
        text: widget.line.house,
        image: widget.line.image,
        children: [
          Shake(count: _shakes, child: SizeChooser(product: widget.product, choice: _choice, price: widget.line.price, onChanged: (choice) => setState(() => _choice = choice))),
          const SizedBox(height: 20),
          GoldButton(
            label: 'Save',
            isWide: true,
            onPressed: () => _choice.problem == null ? Navigator.pop(context, withChoice(widget.line, _choice)) : setState(() => _shakes++),
          ),
        ],
      );
}
