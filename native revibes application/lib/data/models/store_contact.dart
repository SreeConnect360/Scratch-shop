import '../../core/config/app_config.dart';
import '../../core/utils/json.dart';

/// How shoppers reach the store, as saved in the admin under Contact details. Empty parts are not shown.
class StoreContact {
  const StoreContact({this.email = AppConfig.contactEmail, this.phone = '', this.address = ''});

  factory StoreContact.from(Json json) => StoreContact(email: Read.text(json['email'], AppConfig.contactEmail), phone: Read.text(json['phone']), address: Read.text(json['address']));

  final String email;
  final String phone;
  final String address;

  String get phoneLink => 'tel:${phone.replaceAll(RegExp(r'[^+\d]'), '')}';
}
