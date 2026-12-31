import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../data/models/address.dart';
import '../../data/repositories/customer.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/states.dart';
import '../addresses/address_form.dart';
import '../addresses/addresses_page.dart';

/// Where this order goes. A new address is saved with the account too.
class AddressStep extends ConsumerWidget {
  const AddressStep({super.key, required this.chosen, required this.onChosen});

  final int chosen;
  final ValueChanged<int> onChosen;

  Future<void> _edit(BuildContext context, WidgetRef ref, [int? index]) async {
    final now = ref.read(customerProvider).addresses;
    final changed = await showAddressForm(context, address: index == null ? null : now[index]);
    if (changed == null) return;
    final List<Address> next = index == null ? [...now, changed] : [for (final (place, address) in now.indexed) place == index ? changed : address];
    ref.read(customerProvider.notifier).setAddresses(next);
    onChosen(index ?? next.length - 1);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final addresses = ref.watch(customerProvider.select((account) => account.addresses));
    if (addresses.isEmpty) {
      return Notice(icon: Icons.location_on_outlined, title: 'Where should it go?', text: 'Add the address the courier delivers to.', button: 'Add an address', onPressed: () => _edit(context, ref));
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final (index, address) in addresses.indexed)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Semantics(
              selected: index == chosen,
              button: true,
              child: GestureDetector(
                onTap: () => onChosen(index),
                child: InfoCard(
                  isMarked: index == chosen,
                  padding: const EdgeInsets.fromLTRB(14, 14, 14, 4),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(index == chosen ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded, size: 20, color: index == chosen ? Gold.base : context.brand.muted),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            AddressText(address),
                            if (address.problem != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(address.problem!, style: context.texts.bodySmall?.copyWith(color: context.brand.danger))),
                            TextLink(label: 'Change', onPressed: () => _edit(context, ref, index)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        LineButton(label: 'Add an address', icon: const Icon(Icons.add_rounded), isWide: true, onPressed: () => _edit(context, ref)),
      ],
    );
  }
}
