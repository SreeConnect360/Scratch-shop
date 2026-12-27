import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../app_config.dart';
import 'shop_bridge.dart';

/// Shows the Google accounts on this phone, inside the app.
class GoogleAccount {
  Future<void>? _ready;

  /// Google's signed proof of the chosen account, or null when the list was closed.
  Future<String?> choose() async {
    try {
      await (_ready ??= GoogleSignIn.instance.initialize(serverClientId: AppConfig.googleServerClientId));
      final account = await GoogleSignIn.instance.authenticate();
      final proof = account.authentication.idToken;
      if (proof == null) throw const ShopProblem('Google did not confirm this account. Please try again.');
      return proof;
    } on GoogleSignInException catch (error) {
      debugPrint('Google sign-in: ${error.code.name} ${error.description}');
      // Google also reports a wrong setup as "canceled"; its text then speaks of reauthentication.
      final isClosed = error.code == GoogleSignInExceptionCode.canceled &&
          !(error.description ?? '').toLowerCase().contains('reauth');
      if (isClosed) return null;
      throw const ShopProblem('Google sign-in is not available right now. Please sign in with your email.');
    }
  }
}
