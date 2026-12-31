import 'dart:convert';

import '../../core/utils/json.dart';
import 'address.dart';
import 'bag_line.dart';

class Profile {
  const Profile({this.firstName = '', this.lastName = '', this.email = '', this.phone = '', this.gender = '', this.dob = '', this.country = ''});

  final String firstName;
  final String lastName;
  final String email;
  final String phone;
  final String gender;
  final String dob;
  final String country;

  String get fullName => '$firstName $lastName'.trim();

  Profile copyWith({String? email}) =>
      Profile(firstName: firstName, lastName: lastName, email: email ?? this.email, phone: phone, gender: gender, dob: dob, country: country);
}

/// A message about an order or the wallet, kept with the account.
class AccountMessage {
  const AccountMessage({required this.id, required this.title, required this.body, required this.isAboutWallet, required this.at});

  factory AccountMessage.fromJson(Json json) {
    final id = Read.text(json['id']);
    final written = Read.date(json['time']);
    // The oldest messages carry their time only in their id.
    final millis = json['createdAt'] is num ? Read.whole(json['createdAt']) : written?.millisecondsSinceEpoch ?? int.tryParse(RegExp(r'^n-(\d{13})').firstMatch(id)?.group(1) ?? '') ?? 0;
    return AccountMessage(
      id: id,
      title: Read.text(json['title']),
      body: Read.text(json['body']),
      isAboutWallet: Read.text(json['icon']) == 'wallet',
      at: DateTime.fromMillisecondsSinceEpoch(millis),
    );
  }

  final String id;
  final String title;
  final String body;
  final bool isAboutWallet;
  final DateTime at;
}

/// Everything saved with a customer's account. One row of `customer_accounts`.
class Account {
  const Account({this.profile = const Profile(), this.bag = const [], this.wishlist = const [], this.addresses = const [], this.wallet = 0, this.messages = const []});

  factory Account.fromRow(Json row) {
    final profile = Profile(
      firstName: Read.text(row['first_name']),
      lastName: Read.text(row['last_name']),
      email: Read.text(row['email']),
      phone: Read.text(row['phone']),
      gender: Read.text(row['gender']),
      dob: Read.text(row['dob']),
      country: Read.text(row['country']),
    );
    return Account(
      profile: profile,
      bag: BagLine.listFrom(row['cart']),
      wishlist: Read.texts(row['wishlist']),
      addresses: [
        for (final saved in Read.list(row['addresses'])) Address.read(saved, ownerName: profile.fullName, ownerPhone: profile.phone),
      ],
      wallet: Read.number(row['wallet_balance']),
      messages: [for (final message in Read.maps(row['notifications'])) AccountMessage.fromJson(message)],
    );
  }

  final Profile profile;
  final List<BagLine> bag;
  final List<String> wishlist;
  final List<Address> addresses;
  final double wallet;
  final List<AccountMessage> messages;

  Account copyWith({Profile? profile, List<BagLine>? bag, List<String>? wishlist, List<Address>? addresses, double? wallet, List<AccountMessage>? messages}) => Account(
        profile: profile ?? this.profile,
        bag: bag ?? this.bag,
        wishlist: wishlist ?? this.wishlist,
        addresses: addresses ?? this.addresses,
        wallet: wallet ?? this.wallet,
        messages: messages ?? this.messages,
      );

  /// The same shape as the database row, so one reader serves both.
  Json toRow() => {
        'first_name': profile.firstName,
        'last_name': profile.lastName,
        'email': profile.email,
        'phone': profile.phone,
        'gender': profile.gender,
        'dob': profile.dob,
        'country': profile.country,
        'cart': [for (final line in bag) line.toJson()],
        'wishlist': wishlist,
        'addresses': [for (final address in addresses) address.write()],
        'wallet_balance': wallet,
        'notifications': [
          for (final message in messages)
            {'id': message.id, 'title': message.title, 'body': message.body, 'icon': message.isAboutWallet ? 'wallet' : '', 'createdAt': message.at.millisecondsSinceEpoch},
        ],
      };

  String get bagJson => jsonEncode([for (final line in bag) line.toJson()]);
}
