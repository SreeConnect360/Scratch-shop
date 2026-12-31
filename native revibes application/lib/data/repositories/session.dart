import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/app_problem.dart';
import '../../core/storage/secure_store.dart';
import '../../core/utils/json.dart';
import '../models/session.dart';
import 'customer.dart';
import 'providers.dart';

final NotifierProvider<SessionNotifier, Session?> sessionProvider = NotifierProvider(SessionNotifier.new);

/// Counts sessions the server ended, so the app can say once why the customer is signed out.
final NotifierProvider<EndedSessions, int> endedSessionsProvider = NotifierProvider(EndedSessions.new);

class EndedSessions extends Notifier<int> {
  @override
  int build() => 0;

  void add() => state++;
}

class SessionNotifier extends Notifier<Session?> {
  @override
  Session? build() => ref.read(savedOnPhoneProvider).session;

  SecureStore get _store => ref.read(secureStoreProvider);

  Future<Session> signIn(String email, String password) => _open('/api/auth/signin', {'email': email.trim(), 'password': password});

  /// The server checks Google's proof itself; the app never trusts it.
  Future<Session> signInWithGoogle(String proof) => _open('/api/auth/google', {'idToken': proof});

  Future<Session> register({required String name, required String email, required String password, required String proof}) =>
      _open('/api/auth/signup', {'name': name.trim(), 'email': email.trim(), 'password': password, 'verificationToken': proof});

  Future<Session> _open(String path, Json body) async {
    final session = Session.fromJson(await ref.read(apiProvider).post(path, body));
    if (session == null) throw AppProblem.unknown;
    state = session;
    try {
      // Without the account the guest's bag could overwrite the saved one, so signing in waits for it.
      await ref.read(customerProvider.notifier).open(session);
    } on Object {
      state = null;
      rethrow;
    }
    await _store.write(SecureStore.session, session.toJson());
    return session;
  }

  /// [type] is what the code is for; the server words its email accordingly.
  Future<void> sendCode(String email) => ref.read(apiProvider).post('/api/auth/send-otp', {'email': email.trim(), 'type': 'SIGNUP'});

  Future<void> sendResetCode(String email) => ref.read(apiProvider).post('/api/auth/forgot-password', {'email': email.trim()});

  /// Answers the one-time proof that this email belongs to the customer.
  Future<String> checkCode(String email, String code) async {
    final reply = Read.map(await ref.read(apiProvider).post('/api/auth/verify-otp', {'email': email.trim(), 'otp': code}));
    final proof = Read.text(reply['verificationToken']);
    if (proof.isEmpty) throw AppProblem.unknown;
    return proof;
  }

  Future<void> resetPassword({required String email, required String password, required String proof}) => ref.read(apiProvider).post('/api/auth/reset-password', {
        'email': email.trim(),
        'password': password,
        'confirmPassword': password,
        'verificationToken': proof,
      });

  Future<void> changeEmail(String email, String proof) async {
    await ref.read(apiProvider).put('/api/customers/change-email', {'newEmail': email, 'verificationToken': proof});
    ref.read(customerProvider.notifier).showEmail(email);
  }

  Future<void> signOut() async {
    final token = state?.token;
    if (token == null) return;
    await _leavePush();
    try {
      await ref.read(apiProvider).post('/api/auth/logout');
    } on AppProblem {
      // Offline: the session still leaves this phone, and ends by itself on the server.
    }
    await _forget();
  }

  /// Removes the account for good. Nothing changes on this phone unless the server did it.
  Future<void> deleteAccount() async {
    final session = state;
    if (session == null) return;
    await ref.read(apiProvider).delete('/api/customers/${Uri.encodeComponent(session.userId)}');
    await _forget();
  }

  /// The server no longer accepts this token. A newer sign-in is left alone.
  void end(String token) {
    if (state?.token != token) return;
    unawaited(_forget());
    ref.read(endedSessionsProvider.notifier).add();
  }

  Future<void> _leavePush() async {
    final address = await _store.read(SecureStore.pushToken);
    if (address is! String) return;
    try {
      await ref.read(apiProvider).post('/api/push/devices/forget', {'token': address});
    } on AppProblem {
      // The server drops addresses that stop answering.
    }
  }

  Future<void> _forget() async {
    state = null;
    ref.read(customerProvider.notifier).becomeGuest();
    await _store.forgetCustomer();
  }
}
