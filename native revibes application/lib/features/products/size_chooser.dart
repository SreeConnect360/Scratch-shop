import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../app/theme/brand.dart';
import '../../core/utils/format.dart';
import '../../data/models/product.dart';
import '../../shared/animations/press_scale.dart';
import '../../shared/widgets/buttons.dart';
import 'purchase.dart';
import 'size_advisor/parts.dart';

/// Size and quantity, or a quantity for each of several sizes.
class SizeChooser extends StatelessWidget {
  const SizeChooser({super.key, required this.product, required this.choice, required this.price, required this.onChanged, this.help});

  final Product product;
  final SizeChoice choice;

  /// Of one piece, for the sum under several sizes.
  final double price;
  final ValueChanged<SizeChoice> onChanged;

  /// The size advisor, between the heading and the sizes.
  final Widget? help;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: double.infinity,
            child: Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                GoldLabel(choice.isSeveral ? 'Several sizes' : 'Select size'),
                TextLink(label: choice.isSeveral ? 'One size' : 'Order several sizes', icon: Icons.layers_outlined, onPressed: product.isSoldOut ? null : () => onChanged(choice.toggleSeveral())),
              ],
            ),
          ),
          if (help != null) Padding(padding: const EdgeInsets.only(top: 4, bottom: 14), child: help),
          AnimatedSize(
            duration: context.isStill ? Duration.zero : Motion.base,
            curve: Motion.enter,
            alignment: Alignment.topCenter,
            child: choice.isSeveral ? _several(context) : _one(context),
          ),
        ],
      );

  Widget _one(BuildContext context) {
    final units = choice.size == null ? 0 : product.unitsOf(choice.size!);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        LayoutBuilder(
          builder: (_, box) {
            const gap = 10.0;
            final columns = (box.maxWidth / 92).floor().clamp(2, 6);
            final width = (box.maxWidth - gap * (columns - 1)) / columns;
            return Wrap(
              spacing: gap,
              runSpacing: gap,
              children: [
                for (final stock in product.sizeStock)
                  SizedBox(
                    width: width.floorToDouble(),
                    child: _SizeTile(
                      stock: stock,
                      isChosen: stock.size == choice.size,
                      onTap: () {
                        HapticFeedback.selectionClick();
                        onChanged(choice.withSize(stock.size, product));
                      },
                    ),
                  ),
              ],
            );
          },
        ),
        if (units > 0) ...[
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(child: Text('QUANTITY', style: context.texts.labelSmall?.copyWith(color: context.brand.muted, letterSpacing: 1.2))),
              QuantityStepper(value: choice.qty, max: units, onChanged: (qty) => onChanged(choice.withQty(qty))),
            ],
          ),
        ],
      ],
    );
  }

  Widget _several(BuildContext context) {
    final brand = context.brand;
    return Column(
      children: [
        for (final stock in product.sizeStock)
          AnimatedOpacity(
            duration: Motion.fast,
            opacity: stock.units == 0 ? .5 : 1,
            child: Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.fromLTRB(14, 4, 6, 4),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                color: (choice.several![stock.size] ?? 0) > 0 ? Gold.base.withValues(alpha: .1) : brand.card,
                border: Border.all(color: (choice.several![stock.size] ?? 0) > 0 ? Gold.base : brand.border),
              ),
              child: Row(
                children: [
                  SizedBox(width: 52, child: Text(stock.size, style: context.texts.titleMedium)),
                  Expanded(child: Text(stock.units == 0 ? 'Sold out' : '${stock.units} in stock', style: context.texts.bodySmall)),
                  QuantityStepper(value: choice.several![stock.size] ?? 0, min: 0, max: stock.units, what: 'of size ${stock.size}', onChanged: (units) => onChanged(choice.withUnits(stock.size, units))),
                ],
              ),
            ),
          ),
        Row(
          children: [
            Expanded(child: Text('${countOf(choice.units, 'piece')} chosen', style: context.texts.bodyMedium?.copyWith(color: brand.muted))),
            Text(formatMoney(price * choice.units), style: context.texts.titleMedium?.copyWith(color: brand.accent)),
          ],
        ),
      ],
    );
  }
}

class _SizeTile extends StatelessWidget {
  const _SizeTile({required this.stock, required this.isChosen, required this.onTap});

  final SizeStock stock;
  final bool isChosen;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final note = stock.units == 0 ? 'Sold out' : (stock.units <= lowStock ? 'Only ${stock.units} left' : 'In stock');
    return Semantics(
      selected: isChosen,
      child: PressScale(
        onTap: stock.units == 0 ? null : onTap,
        label: 'Size ${stock.size}, $note',
        scale: .94,
        child: AnimatedOpacity(
          duration: Motion.fast,
          opacity: stock.units == 0 ? .45 : 1,
          child: AnimatedContainer(
            duration: Motion.fast,
            padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(14),
              color: isChosen ? Gold.base : context.brand.card,
              border: Border.all(width: 1.6, color: isChosen ? Gold.base : context.brand.ink.withValues(alpha: .12)),
            ),
            child: Column(
              children: [
                Text(stock.size, maxLines: 1, style: context.texts.titleMedium?.copyWith(color: isChosen ? Gold.ink : null)),
                Text(note, maxLines: 1, style: context.texts.labelSmall?.copyWith(fontSize: 10, fontWeight: FontWeight.w400, color: isChosen ? Gold.ink.withValues(alpha: .8) : context.brand.muted)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
