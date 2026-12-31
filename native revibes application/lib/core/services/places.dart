import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

import '../errors/app_problem.dart';
import '../network/api_client.dart';
import '../utils/json.dart';

typedef Place = ({String pincode, String city, String district, String state});

/// Fills in an address from a pincode or from where the phone is.
class Places {
  Places(this._api);

  static const Duration _wait = Duration(seconds: 15);
  static const int _pincodeLength = 6;

  final ApiClient _api;

  /// India Post's directory first, then a second one. Null when neither knows it.
  Future<Place?> ofPincode(String pincode) async => await _fromIndiaPost(pincode) ?? await _fromZippopotam(pincode);

  Future<Place?> _fromIndiaPost(String pincode) async {
    final answer = Read.maps(await _tryGet('https://api.postalpincode.in/pincode/$pincode')).firstOrNull;
    final office = Read.maps(answer?['PostOffice']).firstOrNull;
    if (office == null) return null;
    final name = tidy(office['Name']);
    final district = tidyDistrict(tidy(office['District']), pincode, name);
    final city = [tidy(office['Block']), tidy(office['Division']), district].firstWhere((text) => text.isNotEmpty && text != 'NA', orElse: () => '');
    return (pincode: pincode, city: city, district: district, state: tidy(office['State']));
  }

  Future<Place?> _fromZippopotam(String pincode) async {
    final answer = Read.map(await _tryGet('https://api.zippopotam.us/in/$pincode'));
    final place = Read.maps(answer['places']).firstOrNull;
    if (place == null) return null;
    final city = tidy(place['place name']);
    return (pincode: pincode, city: city, district: city, state: tidy(place['state']));
  }

  Future<Object?> _tryGet(String url) async {
    try {
      return await _api.outside(url);
    } on AppProblem {
      return null;
    }
  }

  /// Asks Android for the location only now, when the customer tapped the button.
  Future<Place> here() async {
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
    if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
      throw const AppProblem("Location isn't allowed for this app. Allow it in your phone's settings, or type the address.");
    }
    if (!await Geolocator.isLocationServiceEnabled()) throw const AppProblem('Location is turned off on this phone. Turn it on, or type the address.');
    final position = await _position();
    final answer = Read.map(await _tryGet(
      'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${position.latitude}&longitude=${position.longitude}&localityLanguage=en',
    ));
    final digits = Read.text(answer['postcode']).replaceAll(RegExp(r'\D'), '');
    final pincode = digits.length == _pincodeLength ? digits : '';
    final known = pincode.isEmpty ? null : await ofPincode(pincode);
    if (answer.isEmpty && known == null) throw const AppProblem('We could not find the address of this place. Please type it.');
    final city = tidy(answer['city']);
    return (
      pincode: pincode,
      city: known?.city ?? city,
      district: known?.district ?? city,
      state: known?.state ?? tidy(answer['principalSubdivision']),
    );
  }

  Future<Position> _position() async {
    try {
      return await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: _wait));
    } on Exception catch (error) {
      debugPrint('Location: $error');
      final last = await Geolocator.getLastKnownPosition();
      if (last != null) return last;
      throw const AppProblem('We could not find where you are. Please type the address.');
    }
  }

  /// "ANDHRA PRADESH" becomes "Andhra Pradesh".
  @visibleForTesting
  static String tidy(Object? value) {
    final text = Read.text(value).replaceAll(RegExp(r'\s+'), ' ');
    if (text.length <= 3 || text != text.toUpperCase()) return text;
    return text.toLowerCase().split(' ').map((word) => word[0].toUpperCase() + word.substring(1)).join(' ');
  }

  /// Districts of Andhra Pradesh were split in 2022; the directories still use the old names.
  @visibleForTesting
  static String tidyDistrict(String district, String pincode, [String office = '']) {
    if (pincode == '533001' || '$office $district'.toLowerCase().contains('kakinada')) return 'Kakinada';
    if (district != 'East Godavari') return district;
    if (pincode.startsWith('5330') || pincode.startsWith('5334')) return 'Kakinada';
    return pincode.startsWith('5332') ? 'Konaseema' : district;
  }
}
