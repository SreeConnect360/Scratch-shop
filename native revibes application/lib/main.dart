import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app/app.dart';
import 'core/storage/local_store.dart';
import 'core/storage/secure_store.dart';
import 'data/repositories/providers.dart';

const int _photoMemory = 180 << 20;

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Room for the photos of a long list, so that scrolling back does not decode them again.
  PaintingBinding.instance.imageCache.maximumSizeBytes = _photoMemory;
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  final secure = SecureStore();
  // The last seen shop is ready before the first picture, so there is something to show at once and offline.
  final (store, saved) = await (LocalStore.open(), SavedOnPhone.read(secure)).wait;
  runApp(ProviderScope(
    overrides: [
      localStoreProvider.overrideWithValue(store),
      secureStoreProvider.overrideWithValue(secure),
      savedOnPhoneProvider.overrideWithValue(saved),
    ],
    child: const ShopApp(),
  ));
}
