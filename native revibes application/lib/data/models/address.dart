import 'dart:convert';

import '../../core/utils/json.dart';

class Address {
  const Address({this.name = '', this.phone = '', this.street = '', this.city = '', this.district = '', this.state = '', this.pincode = ''});

  /// Addresses were saved in several formats over time; this reads all of them.
  factory Address.read(Object? saved, {String ownerName = '', String ownerPhone = ''}) {
    final decoded = saved is String && saved.trim().startsWith('{') ? Read.decoded(saved) : saved;
    final fields = decoded is Map ? Json.from(decoded) : <String, dynamic>{'address': Read.text(saved)};
    if (fields['raw'] is String) return Address.read(fields['raw'], ownerName: ownerName, ownerPhone: ownerPhone);
    final street = Read.text(fields['street_address'], Read.text(fields['street']));
    final pincode = Read.text(fields['zip_code'], Read.text(fields['zip'], Read.text(fields['pincode'])));
    final parts = Address(street: street, city: Read.text(fields['city']), district: Read.text(fields['district']), state: Read.text(fields['state']), pincode: pincode);
    final isWritten = [parts.street, parts.city, parts.state, parts.pincode].any((part) => part.isNotEmpty);
    final place = isWritten ? parts : _fromOneLine(Read.text(fields['address']));
    return place.copyWith(
      name: Read.text(fields['full_name'], Read.text(fields['name'], ownerName)),
      phone: Read.text(fields['phone'], ownerPhone),
    );
  }

  static final RegExp _pincodeInText = RegExp(r'\b\d{6}\b');
  static final RegExp _pincode = RegExp(r'^[1-9]\d{5}$');
  static bool isPincode(String text) => _pincode.hasMatch(text.trim());

  static Address _fromOneLine(String text) {
    final pincode = _pincodeInText.firstMatch(text)?.group(0) ?? '';
    final clean = text.replaceFirst(RegExp(r'-\s*\d{6}\b|\b\d{6}\b'), '').trim().replaceFirst(RegExp(r',\s*$'), '');
    final parts = [for (final part in clean.split(',')) if (part.trim().isNotEmpty) part.trim()];
    if (parts.length < 3) {
      return Address(street: parts.length == 2 ? parts[0] : clean, city: parts.length == 2 ? parts[1] : '', pincode: pincode);
    }
    final hasDistrict = parts.length > 3;
    return Address(
      street: parts.sublist(0, parts.length - (hasDistrict ? 3 : 2)).join(', '),
      district: hasDistrict ? parts[parts.length - 3] : '',
      city: parts[parts.length - 2],
      state: parts.last,
      pincode: pincode,
    );
  }

  final String name;
  final String phone;
  final String street;
  final String city;
  final String district;
  final String state;
  final String pincode;

  Address copyWith({String? name, String? phone, String? street, String? city, String? district, String? state, String? pincode}) => Address(
        name: name ?? this.name,
        phone: phone ?? this.phone,
        street: street ?? this.street,
        city: city ?? this.city,
        district: district ?? this.district,
        state: state ?? this.state,
        pincode: pincode ?? this.pincode,
      );

  static String _join(Iterable<String> parts, String between) => parts.where((part) => part.isNotEmpty).join(between);

  List<String> get lines => [
        for (final line in [street, _join({city, district}, ', '), _join([state, pincode], ' ')])
          if (line.isNotEmpty) line,
      ];

  /// The text an order carries. The courier receives it.
  String get forOrder => '$name, ${_join([street, city, district, state, pincode], ', ')}, Phone: $phone';

  /// Each part on its own, so the courier gets the street exactly as it was typed.
  Map<String, String> toFields() => {
        'name': name.trim(), 'phone': phone.trim(), 'street': street.trim(), 'city': city.trim(), //
        'district': district.trim(), 'state': state.trim(), 'pincode': pincode.trim(),
      };

  /// The saved text also carries the whole address in one line, which older parts of the shop use.
  String write() {
    final clean = toFields();
    return jsonEncode({
      ...clean,
      'address': '${_join([clean['street']!, clean['city']!, clean['district']!, clean['state']!], ', ')} - ${clean['pincode']}',
    });
  }

  /// What still has to be corrected, or null when the address can be saved.
  String? get problem {
    if (name.trim().isEmpty) return 'Enter the name of the person who receives the parcel.';
    if (phone.replaceAll(RegExp(r'\D'), '').length < 10) return 'Enter a phone number with at least 10 digits. The courier calls it.';
    if (!isPincode(pincode)) return 'Enter a 6-digit pincode.';
    if (street.trim().isEmpty) return 'Enter the house number, street and area.';
    if (city.trim().isEmpty) return 'Enter the city or town.';
    if (state.trim().isEmpty) return 'Choose the state.';
    return null;
  }
}
