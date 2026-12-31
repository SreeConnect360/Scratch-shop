import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../core/errors/app_problem.dart';
import '../../data/models/address.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/delivery.dart';
import '../../data/repositories/preferences.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/fields.dart';
import '../../shared/widgets/form_sheet.dart';

/// The real arrival day. It starts with the customer's first saved address, and stays with the address or the pincode
/// they choose instead, also on the next product.
class DeliveryCheck extends ConsumerStatefulWidget {
  const DeliveryCheck({super.key});

  @override
  ConsumerState<DeliveryCheck> createState() => _DeliveryCheckState();
}

class _DeliveryCheckState extends ConsumerState<DeliveryCheck> {
  static const String _other = 'other';
  static const String _otherText = 'Another pincode';

  final TextEditingController _pincode = TextEditingController();
  DeliveryAnswer? _answer;
  String? _problem;
  bool _isBusy = false;
  bool _isTyping = false;

  /// Tells two addresses with the same pincode apart.
  Address? _chosen;

  @override
  void initState() {
    super.initState();
    final chosen = ref.read(pincodeProvider);
    final known = chosen.isNotEmpty ? chosen : _homeOf(ref.read(customerProvider).addresses);
    if (!Address.isPincode(known)) return;
    _pincode.text = known;
    WidgetsBinding.instance.addPostFrameCallback((_) => _check());
  }

  static String _shortOf(Address address) => address.city.isEmpty ? address.pincode : '${address.pincode}, ${address.city}';

  static String _homeOf(List<Address> addresses) => addresses.where((address) => Address.isPincode(address.pincode)).firstOrNull?.pincode ?? '';

  @override
  void dispose() {
    _pincode.dispose();
    super.dispose();
  }

  Future<void> _check() async {
    final wanted = _pincode.text;
    if (!mounted) return;
    if (!Address.isPincode(wanted)) {
      setState(() {
        _answer = null;
        _problem = 'Enter a 6-digit pincode.';
      });
      return;
    }
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    try {
      final answer = await ref.read(deliveryProvider)(wanted);
      if (!mounted) return;
      _answer = answer;
    } on AppProblem catch (problem) {
      _answer = null;
      _problem = problem.isOffline ? "You're offline, so the arrival day can't be checked now." : problem.message;
    }
    if (mounted) setState(() => _isBusy = false);
  }

  void _choose(Address? wanted, String home) {
    _chosen = wanted;
    if (wanted == null) {
      setState(() {
        _isTyping = true;
        _pincode.clear();
        _answer = null;
        _problem = null;
      });
      return;
    }
    _isTyping = false;
    _pincode.text = wanted.pincode;
    // Going back to the first address means following it again, also when it is edited later.
    ref.read(pincodeProvider.notifier).set(wanted.pincode == home ? '' : wanted.pincode);
    _check();
  }

  void _checkTyped() {
    FocusManager.instance.primaryFocus?.unfocus();
    if (Address.isPincode(_pincode.text)) ref.read(pincodeProvider.notifier).set(_pincode.text);
    _check();
  }

  @override
  Widget build(BuildContext context) {
    final brand = context.brand;
    final addresses = ref.watch(customerProvider.select((account) => account.addresses));
    final places = [for (final address in addresses) if (Address.isPincode(address.pincode)) address];
    final fitting = places.where((address) => address.pincode == _pincode.text);
    // The list is read anew after every sync, so the words are compared.
    final chosen = fitting.where((address) => address.lines.join() == _chosen?.lines.join()).firstOrNull ?? fitting.firstOrNull;
    final showsField = places.isEmpty || _isTyping || _pincode.text.isNotEmpty && chosen == null;
    final (text, color) = _problem != null ? (_problem!, brand.danger) : (_answer?.text ?? '', _answer?.isPossible ?? false ? brand.success : brand.ink);
    return InfoCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [Icon(Icons.local_shipping_outlined, size: 20, color: brand.accent), const SizedBox(width: 8), Expanded(child: Text('When will it arrive?', style: context.texts.titleSmall))]),
          const SizedBox(height: 12),
          if (places.isNotEmpty)
            ChoiceBox(
              label: 'Deliver to',
              value: showsField || chosen == null ? _other : '${places.indexOf(chosen)}',
              options: [for (var place = 0; place < places.length; place++) '$place', _other],
              hint: 'Choose a pincode',
              // The whole address to choose from, and only its pincode and town once it is chosen.
              shownAs: (option) => option == _other ? _otherText : places[int.parse(option)].lines.join(', '),
              shortAs: (option) => option == _other ? _otherText : _shortOf(places[int.parse(option)]),
              onChanged: (option) => _choose(option == _other ? null : places[int.parse(option)], places.first.pincode),
            ),
          if (showsField)
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _pincode,
                    keyboardType: TextInputType.number,
                    textInputAction: TextInputAction.done,
                    autofillHints: const [AutofillHints.postalCode],
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
                    onChanged: (_) => _isTyping = true,
                    onSubmitted: (_) => _checkTyped(),
                    decoration: const InputDecoration(hintText: 'Your pincode', isDense: true),
                  ),
                ),
                const SizedBox(width: 10),
                GoldButton(label: 'Check', isBusy: _isBusy, onPressed: _checkTyped),
              ],
            ),
          AnimatedSize(
            duration: Motion.base,
            alignment: Alignment.topLeft,
            child: _isBusy && !showsField
                ? Text('Checking the arrival day…', style: context.texts.bodySmall)
                : text.isEmpty
                    ? const SizedBox(width: double.infinity)
                    : Padding(padding: EdgeInsets.only(top: showsField ? 12 : 0), child: Semantics(liveRegion: true, child: Text(text, style: context.texts.titleSmall?.copyWith(color: color)))),
          ),
        ],
      ),
    );
  }
}
