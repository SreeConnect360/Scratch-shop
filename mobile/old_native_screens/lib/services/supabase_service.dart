import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../config/app_config.dart';
import 'cache_service.dart';

/// Centralised Supabase service for authentication, Google OAuth, session persistence, and API calls.
class SupabaseService {
  SupabaseService._();
  static final SupabaseService instance = SupabaseService._();

  bool _initialised = false;
  bool get isInitialised => _initialised;

  // Web Client ID required for Google OAuth on Android to obtain OpenID idToken
  static const String _webClientId = '855678728689-ei0i6duqodu28lud20fllq7ue1qsr3ad.apps.googleusercontent.com';

  late final GoogleSignIn _googleSignIn = GoogleSignIn(
    serverClientId: _webClientId,
    scopes: ['email', 'profile'],
  );

  /// Safe initialization of Supabase client.
  Future<void> initialise() async {
    if (_initialised) return;

    try {
      if (AppConfig.supabaseUrl.isNotEmpty && AppConfig.supabaseAnonKey.isNotEmpty) {
        await Supabase.initialize(
          url: AppConfig.supabaseUrl,
          anonKey: AppConfig.supabaseAnonKey,
          debug: kDebugMode,
        );
        _initialised = true;
      }
    } catch (e) {
      debugPrint('Supabase init warning (continuing with offline fallback): $e');
      _initialised = false;
    }
  }

  /// Google Sign-In through the native SDK. Returns the Supabase access token that proves it, or null if cancelled.
  Future<String?> signInWithGoogleNative() async {
    if (!_initialised) await initialise();
    try {
      // Force sign out first so Gmail account picker tab always pops up
      await _googleSignIn.signOut();
    } on Exception catch (e) {
      debugPrint('Google sign-out before sign-in failed: $e');
    }
    final googleUser = await _googleSignIn.signIn();
    if (googleUser == null) return null;

    final googleAuth = await googleUser.authentication;
    final idToken = googleAuth.idToken;
    if (idToken == null) throw const AuthException('Google did not confirm this account. Please try again.');
    final response = await Supabase.instance.client.auth.signInWithIdToken(
      provider: OAuthProvider.google,
      idToken: idToken,
      accessToken: googleAuth.accessToken,
    );
    return response.session?.accessToken;
  }

  /// Sync local session and refresh tokens when connectivity is restored.
  Future<void> syncSessionAndData() async {
    if (!_initialised) return;
    try {
      final session = currentSession;
      if (session != null && session.isExpired) {
        await Supabase.instance.client.auth.refreshSession();
      }
    } catch (e) {
      debugPrint('Sync session error: $e');
    }
  }

  /// Get current auth session safely.
  Session? get currentSession {
    if (!_initialised) return null;
    try {
      return Supabase.instance.client.auth.currentSession;
    } catch (e) {
      debugPrint('Supabase current session error: $e');
      return null;
    }
  }

  /// Get current user safely.
  User? get currentUser {
    if (!_initialised) return null;
    try {
      return Supabase.instance.client.auth.currentUser;
    } catch (e) {
      debugPrint('Supabase current user error: $e');
      return null;
    }
  }

  /// Sign out safely.
  Future<void> signOut() async {
    if (!_initialised) return;
    try {
      await _googleSignIn.signOut();
      await Supabase.instance.client.auth.signOut();
      await CacheService.instance.clearContent();
    } catch (e) {
      debugPrint('Supabase sign out error: $e');
    }
  }

  SupabaseClient get client => Supabase.instance.client;
}
