import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../config/app_config.dart';
import '../errors/app_problem.dart';

/// Android's own list of the Google accounts on this phone.
class GoogleAccount {
  Future<void>? _ready;

  /// Google's signed proof of the chosen account, or null when the list was closed. Our server checks it.
  Future<String?> choose() async {
    try {
      await (_ready ??= GoogleSignIn.instance.initialize(serverClientId: AppConfig.googleServerClientId));
      final account = await GoogleSignIn.instance.authenticate();
      final proof = account.authentication.idToken;
      if (proof == null) throw const AppProblem('Google did not confirm this account. Please try again.');
      return proof;
    } on GoogleSignInException catch (error) {
      debugPrint('Google sign-in: ${error.code.name} ${error.description}');
      // Google also reports a wrong setup as "canceled"; its text then speaks of reauthentication.
      final isClosed = error.code == GoogleSignInExceptionCode.canceled && !(error.description ?? '').toLowerCase().contains('reauth');
      if (isClosed) return null;
      throw const AppProblem('Google sign-in is not available right now. Please sign in with your email.');
    }
  }

  /// The next sign-in asks which account to use again.
  Future<void> forget() async {
    if (_ready == null) return;
    try {
      await GoogleSignIn.instance.signOut();
    } on GoogleSignInException catch (error) {
      debugPrint('Google sign-out: ${error.code.name}');
    }
  }
}
