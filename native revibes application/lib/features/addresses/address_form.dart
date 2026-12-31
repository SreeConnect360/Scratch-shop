import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/app_problem.dart';
import '../../core/services/places.dart';
import '../../data/models/address.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/services.dart';
import '../../data/rules/regions.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/fields.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';

/// Answers the address as typed, or null when the form was closed.
Future<Address?> showAddressForm(BuildContext context, {Address? address}) => showFormSheet<Address>(context, AddressForm(address: address));

class AddressForm extends ConsumerStatefulWidget {
  const AddressForm({super.key, this.address});

  final Address? address;

  @override
  ConsumerState<AddressForm> createState() => _AddressFormState();
}

class _AddressFormState extends ConsumerState<AddressForm> {
  static const int _pincodeLength = 6;
  static const int _longestStreet = 200;

  late final Address _start = widget.address ?? _forOwner();
  late final TextEditingController _name = TextEditingController(text: _start.name);
  late final TextEditingController _phone = TextEditingController(text: _start.phone);
  late final TextEditingController _pincode = TextEditingController(text: _start.pincode);
  late final TextEditingController _street = TextEditingController(text: _start.street);
  late final TextEditingController _city = TextEditingController(text: _start.city);
  late final TextEditingController _district = TextEditingController(text: _start.district);
  late String _state = _stateNamed(_start.state);
  bool _isLocating = false;
  bool _isLookingUp = false;
  String? _problem;

  Address _forOwner() {
    final profile = ref.read(customerProvider).profile;
    return Address(name: profile.fullName, phone: profile.phone);
  }

  /// Directories write some states differently; the known spelling wins, anything else stays as it is.
  static String _stateNamed(String name) => indianStates.where((state) => state.toLowerCase() == name.trim().toLowerCase()).firstOrNull ?? name.trim();

  @override
  void dispose() {
    for (final field in [_name, _phone, _pincode, _street, _city, _district]) {
      field.dispose();
    }
    super.dispose();
  }

  void _fill(Place place) => setState(() {
        if (place.pincode.isNotEmpty) _pincode.text = place.pincode;
        if (place.city.isNotEmpty) _city.text = place.city;
        if (place.district.isNotEmpty) _district.text = place.district;
        if (place.state.isNotEmpty) _state = _stateNamed(place.state);
      });

  Future<void> _lookUp(String pincode) async {
    if (!Address.isPincode(pincode)) return;
    setState(() => _isLookingUp = true);
    final place = await ref.read(placesProvider).ofPincode(pincode);
    if (!mounted) return;
    setState(() => _isLookingUp = false);
    // They may have typed on while the answer was on its way.
    if (place != null && _pincode.text == pincode) _fill(place);
  }

  /// Fills everything but the house number and street: only the customer knows those exactly.
  Future<void> _locate() async {
    setState(() {
      _isLocating = true;
      _problem = null;
    });
    String? problem;
    try {
      final place = await ref.read(placesProvider).here();
      if (!mounted) return;
      _fill(place);
    } on AppProblem catch (error) {
      problem = error.message;
    }
    if (!mounted) return;
    setState(() {
      _isLocating = false;
      _problem = problem;
    });
  }

  void _save() {
    final address = Address(
      name: _name.text.trim(),
      phone: _phone.text.trim(),
      street: _street.text.trim(),
      city: _city.text.trim(),
      district: _district.text.trim(),
      state: _state,
      pincode: _pincode.text.trim(),
    );
    final problem = address.problem;
    if (problem != null) return setState(() => _problem = problem);
    Navigator.pop(context, address);
  }

  @override
  Widget build(BuildContext context) => FormSheet(
        title: widget.address == null ? 'New address' : 'Change address',
        children: [
          LineButton(
            label: _isLocating ? 'Finding your location' : 'Use my location',
            icon: const Icon(Icons.my_location_rounded),
            isBusy: _isLocating,
            isWide: true,
            onPressed: _locate,
          ),
          const SizedBox(height: 18),
          TextBox(label: 'Full name', controller: _name, formatters: nameLetters, capitalization: TextCapitalization.words, autofill: const [AutofillHints.name]),
          TextBox(label: 'Phone number', controller: _phone, keyboard: TextInputType.phone, autofill: const [AutofillHints.telephoneNumber]),
          TextBox(
            label: 'Pincode',
            controller: _pincode,
            keyboard: TextInputType.number,
            formatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(_pincodeLength)],
            autofill: const [AutofillHints.postalCode],
            end: _isLookingUp ? const Padding(padding: EdgeInsets.all(14), child: SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2))) : null,
            onChanged: (text) => unawaited(_lookUp(text)),
          ),
          TextBox(
            label: 'House number, street and area',
            controller: _street,
            capitalization: TextCapitalization.words,
            maxLength: _longestStreet,
            autofill: const [AutofillHints.streetAddressLine1],
          ),
          TextBox(label: 'City or town', controller: _city, capitalization: TextCapitalization.words, autofill: const [AutofillHints.addressCity]),
          TextBox(label: 'District', controller: _district, isOptional: true, capitalization: TextCapitalization.words, action: TextInputAction.done),
          ChoiceBox(label: 'State', value: _state, options: indianStates, onChanged: (state) => setState(() => _state = state)),
          FormProblem(_problem),
          GoldButton(label: 'Save address', isWide: true, onPressed: _save),
        ],
      );
}
