import 'package:flutter/material.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../core/utils/format.dart';
import '../../data/models/bag_line.dart';
import '../../data/models/order.dart' show sizesOf;
import '../../data/models/product.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/photo.dart';

/// One piece in the bag: chosen for this order or not, its sizes and its price.
class LineCard extends StatelessWidget {
  const LineCard({super.key, required this.line, required this.product, required this.isChosen, required this.onChoose, required this.onQty, required this.onEdit, required this.onRemove});

  final BagLine line;

  /// Null when the shop no longer has it, or has not loaded yet.
  final Product? product;
  final bool isChosen;
  final ValueChanged<bool> onChoose;
  final ValueChanged<int> onQty;
  final VoidCallback onEdit;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final brand = context.brand;
    final canBuy = line.unavailable == null;
    final stock = product?.unitsOf(line.selectedSize) ?? line.qty;
    void open() => product == null ? null : context.openProduct(product!);
    return InfoCard(
      padding: const EdgeInsets.fromLTRB(2, 10, 10, 10),
      isMarked: isChosen && canBuy,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(
            label: 'Order ${line.name}',
            child: Checkbox(value: isChosen && canBuy, activeColor: Gold.base, checkColor: Gold.ink, onChanged: canBuy ? (value) => onChoose(value ?? false) : null),
          ),
          GestureDetector(
            onTap: open,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: Opacity(opacity: canBuy ? 1 : .5, child: SizedBox(width: 78, height: 100, child: Photo(line.image, fallback: product?.image ?? '', label: line.name))),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onTap: open,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (line.house.isNotEmpty) Text(line.house.toUpperCase(), maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.labelSmall?.copyWith(color: brand.accent, letterSpacing: 1)),
                            Text(line.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.texts.titleSmall),
                          ],
                        ),
                      ),
                    ),
                    RoundButton(icon: Icons.delete_outline_rounded, label: 'Remove ${line.name}', size: 34, iconSize: 19, ink: brand.muted, onPressed: onRemove),
                  ],
                ),
                InkWell(
                  borderRadius: BorderRadius.circular(8),
                  onTap: product == null || product!.isSoldOut ? null : onEdit,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Flexible(child: Text(line.isMultiSize ? 'Sizes ${sizesOf(line)}' : 'Size ${line.selectedSize}', style: context.texts.bodySmall?.copyWith(color: brand.ink))),
                        if (product != null && !product!.isSoldOut) ...[const SizedBox(width: 6), Icon(Icons.edit_outlined, size: 15, color: brand.accent, semanticLabel: 'Change size and quantity')],
                      ],
                    ),
                  ),
                ),
                if (line.appliedCoupon != null) Text('Coupon ${line.appliedCoupon} applied', style: context.texts.bodySmall?.copyWith(color: brand.success)),
                if (!canBuy)
                  Text(line.unavailable!, style: context.texts.bodySmall?.copyWith(color: brand.danger))
                else
                  SizedBox(
                    width: double.infinity,
                    child: Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 10,
                    children: [
                      if (line.isMultiSize) Text(countOf(line.qty, 'piece'), style: context.texts.bodySmall) else QuantityStepper(value: line.qty, max: stock < line.qty ? line.qty : stock, onChanged: onQty),
                      Text(formatMoney(line.total), style: context.texts.titleSmall?.copyWith(color: brand.accent)),
                    ],
                  ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
