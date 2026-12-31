import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/services/google_account.dart';
import '../../core/services/payment.dart';
import '../../core/services/phone.dart';
import '../../core/services/photos.dart';
import '../../core/services/places.dart';
import '../../core/services/push_messages.dart';
import 'providers.dart';

/// Parts of the phone. Providers, so that tests can put something else in their place.
final Provider<GoogleAccount> googleAccountProvider = Provider((_) => GoogleAccount());
final Provider<Payment> paymentProvider = Provider((_) => Payment());
final Provider<PushMessages> pushMessagesProvider = Provider((_) => PushMessages());
final Provider<OpenedLinks> openedLinksProvider = Provider((_) => OpenedLinks());
final Provider<Documents> documentsProvider = Provider((_) => Documents());
final Provider<PhoneScreen> phoneScreenProvider = Provider((_) => PhoneScreen());
final Provider<Photos> photosProvider = Provider((_) => Photos());
final Provider<Places> placesProvider = Provider((ref) => Places(ref.read(apiProvider)));
