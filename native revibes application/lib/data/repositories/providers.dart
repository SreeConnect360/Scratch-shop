import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import '../../core/storage/local_store.dart';
import '../../core/storage/secure_store.dart';
import '../models/session.dart';
import 'session.dart';

/// What was read from the phone before the first picture was drawn.
class SavedOnPhone {
  const SavedOnPhone({this.session, this.account, this.orders});

  static Future<SavedOnPhone> read(SecureStore store) async {
    final [session, account, orders] = await Future.wait([store.read(SecureStore.session), store.read(SecureStore.account), store.read(SecureStore.orders)]);
    return SavedOnPhone(session: Session.fromJson(session), account: account, orders: orders);
  }

  final Session? session;
  final Object? account;
  final Object? orders;
}

/// These three are filled in by main.dart, and by tests.
final Provider<LocalStore> localStoreProvider = Provider((_) => LocalStore.inMemory());
final Provider<SecureStore> secureStoreProvider = Provider((_) => SecureStore());
final Provider<SavedOnPhone> savedOnPhoneProvider = Provider((_) => const SavedOnPhone());

final Provider<ApiClient> apiProvider = Provider(
  (ref) => ApiClient(
    readToken: () => ref.read(sessionProvider)?.token,
    onSessionEnded: (token) => ref.read(sessionProvider.notifier).end(token),
  ),
);

/// Whether the phone has a network at all. Starts optimistic, so nothing flashes at the start.
final NotifierProvider<OnlineStatus, bool> onlineProvider = NotifierProvider(OnlineStatus.new);

class OnlineStatus extends Notifier<bool> {
  @override
  bool build() {
    final connectivity = Connectivity();
    final changes = connectivity.onConnectivityChanged.listen(_read, onError: (Object error) => debugPrint('Network state is unknown: $error'));
    ref.onDispose(changes.cancel);
    unawaited(check());
    return true;
  }

  Future<bool> check() async {
    try {
      _read(await Connectivity().checkConnectivity());
    } on Exception catch (error) {
      debugPrint('Network state is unknown: $error');
    }
    return state;
  }

  void _read(List<ConnectivityResult> networks) => state = networks.any((network) => network != ConnectivityResult.none);
}
