import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../data/models/address.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/session.dart';
import '../home/shell.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/page_frame.dart';
import '../../shared/widgets/states.dart';
import 'address_form.dart';

/// Saved addresses. The first one is where parcels go unless another is chosen.
class AddressesPage extends ConsumerWidget {
  const AddressesPage({super.key});

  Future<void> _edit(BuildContext context, WidgetRef ref, [Address? known]) async {
    final changed = await showAddressForm(context, address: known);
    if (changed == null) return;
    final now = ref.read(customerProvider).addresses;
    ref.read(customerProvider.notifier).setAddresses(known == null ? [...now, changed] : [for (final address in now) identical(address, known) ? changed : address]);
    showMessage(null, 'Address saved.');
  }

  Future<void> _remove(BuildContext context, WidgetRef ref, Address address) async {
    final isSure = await askToConfirm(context, title: 'Remove this address?', text: 'Orders you already placed are not changed.', confirm: 'Remove');
    if (!isSure) return;
    ref.read(customerProvider.notifier).setAddresses([for (final other in ref.read(customerProvider).addresses) if (!identical(other, address)) other]);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(sessionProvider) == null) {
      return const PageFrame(title: 'Addresses', tab: ShopTab.account, child: SignInNotice(icon: Icons.location_on_outlined, title: 'Your addresses', text: 'Sign in to save addresses and check out faster.'));
    }
    final addresses = ref.watch(customerProvider.select((account) => account.addresses));
    final notifier = ref.read(customerProvider.notifier);
    return PageFrame(
      tab: ShopTab.account,
      title: 'Addresses',
      child: NarrowList(
        onRefresh: notifier.refresh,
        children: [
          if (addresses.isEmpty)
            Notice(
              icon: Icons.location_on_outlined,
              title: 'No address yet',
              text: 'You have no saved addresses. Add one to check out faster.',
              button: 'Add an address',
              onPressed: () => _edit(context, ref),
            )
          else ...[
            for (final (index, address) in addresses.indexed)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: InfoCard(
                  isMarked: index == 0,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (index == 0)
                        Padding(padding: const EdgeInsets.only(bottom: 6), child: Text('We deliver here first', style: context.texts.labelMedium?.copyWith(color: context.brand.accent))),
                      AddressText(address),
                      Wrap(
                        spacing: 4,
                        children: [
                          TextLink(label: 'Change', onPressed: () => _edit(context, ref, address)),
                          TextLink(label: 'Remove', color: context.brand.danger, onPressed: () => _remove(context, ref, address)),
                          if (index > 0)
                            TextLink(
                              label: 'Deliver here first',
                              onPressed: () => notifier.setAddresses([address, for (final other in addresses) if (!identical(other, address)) other]),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            const SizedBox(height: 4),
            LineButton(label: 'Add an address', icon: const Icon(Icons.add_rounded), isWide: true, onPressed: () => _edit(context, ref)),
          ],
        ],
      ),
    );
  }
}

/// Name, the lines of the address and the phone number.
class AddressText extends StatelessWidget {
  const AddressText(this.address, {super.key});

  final Address address;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(address.name, style: context.texts.titleMedium),
          const SizedBox(height: 4),
          for (final line in address.lines) Text(line, style: context.texts.bodyMedium?.copyWith(color: context.brand.muted)),
          if (address.phone.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text(address.phone, style: context.texts.bodyMedium)),
        ],
      );
}
