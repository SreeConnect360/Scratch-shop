import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../app/window.dart';
import '../../data/models/product.dart';
import '../../data/repositories/customer.dart';
import '../../shared/animations/reveal.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/photo.dart';
import '../../shared/widgets/price_drop.dart';
import 'purchase.dart';
import 'size_advisor/size_help.dart';
import 'size_chooser.dart';

/// Adds a piece from its card, without opening its page.
Future<void> showQuickAdd(BuildContext context, Product product) => showModalBottomSheet<void>(
      context: context,
      anchorPoint: handSide,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => QuickAddSheet(product),
    );

/// Says that something is in the bag, and offers to look.
void showAdded(BuildContext context, String name) {
  HapticFeedback.mediumImpact();
  showMessage(context, '$name is in your bag.', action: 'View bag', onAction: () => context.openPage('/?tab=bag'));
}

class QuickAddSheet extends ConsumerStatefulWidget {
  const QuickAddSheet(this.product, {super.key});

  final Product product;

  @override
  ConsumerState<QuickAddSheet> createState() => _QuickAddSheetState();
}

class _QuickAddSheetState extends ConsumerState<QuickAddSheet> {
  late SizeChoice _choice = SizeChoice.first(widget.product);
  int _shakes = 0;

  void _add(SizeChoice choice) {
    final problem = choice.problem;
    if (problem != null) {
      setState(() => _shakes++);
      return;
    }
    ref.read(customerProvider.notifier).addToBag(lineOf(widget.product, choice));
    // The page below stays, so the message is shown there.
    final page = Navigator.of(context)..pop();
    showAdded(page.context, widget.product.name);
  }

  void _seeDetails() {
    final page = Navigator.of(context)..pop();
    page.context.openProduct(widget.product);
  }

  @override
  Widget build(BuildContext context) {
    final product = widget.product;
    final pricing = product.pricing;
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + context.coveredBelow),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 72, height: 90, child: Photo(product.image))),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(child: Text(product.house.toUpperCase(), maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.labelSmall?.copyWith(color: context.brand.accent, letterSpacing: 1))),
                        TextLink(label: 'See all details', onPressed: _seeDetails),
                      ],
                    ),
                    Text(product.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.texts.titleMedium),
                    const SizedBox(height: 4),
                    Wrap(
                      spacing: 8,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(pricing.text, style: context.texts.titleMedium?.copyWith(color: context.brand.accent)),
                        if (pricing.originalText case final before?) Text(before, style: context.texts.bodySmall?.copyWith(decoration: TextDecoration.lineThrough)),
                        if (pricing.percentOff > 0) PriceDrop(pricing.percentOff, size: 14),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Shake(
            count: _shakes,
            child: SizeChooser(
              product: product,
              choice: _choice,
              price: pricing.value,
              onChanged: (choice) => setState(() => _choice = choice),
              help: SizeHelp(
                product: product,
                onAnswer: (answer) {
                  final choice = SizeChoice(size: _choice.size, qty: _choice.qty).withSize(answer.size, product);
                  answer.addsToBag ? _add(choice) : setState(() => _choice = choice);
                },
              ),
            ),
          ),
          const SizedBox(height: 20),
          GoldButton(label: 'Add to bag', icon: const Icon(Icons.shopping_bag_outlined), isWide: true, onPressed: () => _add(_choice)),
        ],
      ),
    );
  }
}
