import 'package:flutter/material.dart';
import '../models/user_profile.dart';
import '../services/supabase_service.dart';
import '../services/cache_service.dart';
import '../services/haptic_service.dart';
import '../services/api_service.dart';
import '../services/session_store.dart';

enum AuthStatus { unauthenticated, authenticating, authenticated, error }

/// Provider managing User Authentication, Session State, Customer Directory Synchronization, and Real Database Sync.
class AuthProvider extends ChangeNotifier {
  AuthStatus _status = AuthStatus.unauthenticated;
  AuthStatus get status => _status;

  UserProfile? _userProfile;
  UserProfile? get userProfile => _userProfile;

  bool get isAuthenticated => _status == AuthStatus.authenticated && _userProfile != null;

  String? _errorMessage;
  String? get errorMessage => _errorMessage;

  AuthProvider() {
    _initSession();
  }

  Future<void> _initSession() async {
    await SessionStore.instance.load();
    final userId = SessionStore.instance.userId;
    if (SessionStore.instance.token == null || userId == null) {
      _status = AuthStatus.unauthenticated;
      notifyListeners();
      return;
    }
    // Private data still needs a session the server accepts; the cache only fills the screen when offline.
    final cust = await ApiService.instance.fetchCustomer(userId);
    final cached = CacheService.instance.getJson('user_profile');
    if (cust != null) {
      _userProfile = UserProfile.fromJson(cust);
    } else if (cached is Map<String, dynamic>) {
      _userProfile = UserProfile.fromJson(cached);
    }
    _status = _userProfile == null ? AuthStatus.unauthenticated : AuthStatus.authenticated;
    notifyListeners();
    if (cust != null) await _syncLastLogin();
  }

  Future<bool> _finishSignIn(Map<String, dynamic> result) async {
    final user = result['user'];
    if (result['success'] != true || user is! Map) {
      _status = AuthStatus.error;
      _errorMessage = result['message']?.toString() ?? 'Sign in failed. Please try again.';
      await HapticService.instance.errorNotification();
      notifyListeners();
      return false;
    }
    final userId = user['userId'].toString();
    final cust = await ApiService.instance.fetchCustomer(userId);
    _userProfile = cust != null
        ? UserProfile.fromJson(cust)
        : UserProfile(id: userId, email: user['email'].toString(), fullName: user['name'].toString());
    _status = AuthStatus.authenticated;
    await CacheService.instance.putJson('user_profile', _userProfile!.toJson());
    await _syncLastLogin();
    await HapticService.instance.successNotification();
    notifyListeners();
    return true;
  }

  void _startAuthenticating() {
    _status = AuthStatus.authenticating;
    _errorMessage = null;
    notifyListeners();
  }

  Future<void> _syncLastLogin() async {
    if (_userProfile == null) return;
    try {
      final targetId = _userProfile!.id.startsWith('USR-') ? _userProfile!.id : 'USR-${_userProfile!.id}';
      final nowStr = DateTime.now().toIso8601String();
      await ApiService.instance.syncCustomerRecord({
        'id': targetId,
        'email': _userProfile!.email,
        'lastLogin': nowStr,
      });
    } catch (e) {
      debugPrint('Error syncing lastLogin to backend: $e');
    }
  }

  /// Trigger Email OTP dispatch from Spring Boot backend
  Future<Map<String, dynamic>> sendOtp(String email, String type) async {
    return await ApiService.instance.sendOtp(email, type);
  }

  /// Verify Email OTP against Spring Boot backend
  Future<Map<String, dynamic>> verifyOtp(String email, String otp) async {
    return await ApiService.instance.verifyOtp(email, otp);
  }

  /// Trigger Forgot Password OTP
  Future<Map<String, dynamic>> forgotPassword(String email) async {
    return await ApiService.instance.forgotPassword(email);
  }

  /// Reset Password with OTP
  Future<Map<String, dynamic>> resetPassword(String email, String password, String confirmPassword) async {
    return await ApiService.instance.resetPassword(email, password, confirmPassword);
  }

  /// Google Sign-In: Google and Supabase prove the identity, the backend opens the session
  Future<bool> signInWithGoogle() async {
    _startAuthenticating();
    try {
      final accessToken = await SupabaseService.instance.signInWithGoogleNative();
      if (accessToken != null) {
        return _finishSignIn(await ApiService.instance.signInWithSupabaseToken(accessToken));
      }
    } on Exception catch (e) {
      debugPrint('Google Sign-In error: $e');
    }
    return _finishSignIn({'success': false, 'message': 'Google Sign-In was cancelled or failed to authenticate.'});
  }

  /// Sign in with Email and Password
  Future<bool> signInWithEmail(String email, String password) async {
    _startAuthenticating();
    return _finishSignIn(await ApiService.instance.signInBackend(email, password));
  }

  /// Register an email that was verified with [verifyOtp]
  Future<bool> signUpWithEmail(String email, String password, String fullName) async {
    _startAuthenticating();
    return _finishSignIn(await ApiService.instance.signUpBackend(fullName, email, password));
  }

  /// Update User Profile details and sync to backend Customer Directory
  Future<bool> updateProfile({
    String? fullName,
    String? phone,
    String? gender,
    String? dob,
    String? country,
    String? avatarUrl,
  }) async {
    if (_userProfile == null) return false;

    final updated = _userProfile!.copyWith(
      fullName: fullName,
      phone: phone,
      gender: gender,
      dob: dob,
      country: country,
      avatarUrl: avatarUrl,
    );

    _userProfile = updated;
    notifyListeners();

    await CacheService.instance.putJson('user_profile', updated.toJson());

    final nameParts = (fullName ?? _userProfile!.fullName).trim().split(RegExp(r'\s+'));
    final fName = nameParts.isNotEmpty ? nameParts.first : 'Customer';
    final lName = nameParts.length > 1 ? nameParts.sublist(1).join(' ') : '';

    final targetId = _userProfile!.id.startsWith('USR-') ? _userProfile!.id : 'USR-${_userProfile!.id}';

    final success = await ApiService.instance.syncCustomerRecord({
      'id': targetId,
      'firstName': fName,
      'lastName': lName,
      'email': _userProfile!.email,
      'phone': phone ?? _userProfile!.phone,
      'gender': gender ?? _userProfile!.gender,
      'dob': dob ?? _userProfile!.dob,
      'country': country ?? _userProfile!.country,
      'avatar': avatarUrl ?? _userProfile!.avatarUrl,
      'lastLogin': DateTime.now().toIso8601String(),
    });

    return success;
  }

  /// Move the account to an email that was verified with [verifyOtp]
  Future<Map<String, dynamic>> updateEmail(String newEmail) async {
    final profile = _userProfile;
    if (profile == null) return {'success': false, 'message': 'Please sign in first.'};
    final result = await ApiService.instance.changeEmail(newEmail);
    if (result['success'] == true) await _saveProfile(profile.copyWith(email: newEmail.trim().toLowerCase()));
    return result;
  }

  /// Redeem Gift Card / Voucher Code into Wallet
  Future<Map<String, dynamic>> redeemGiftCard(String code) async {
    final profile = _userProfile;
    if (profile == null) return {'success': false, 'message': 'Please sign in first.'};
    final result = await ApiService.instance.redeemWalletCode(code.trim().toUpperCase());
    final amount = result['amount'];
    final balance = result['walletBalance'];
    if (result['success'] != true || amount is! num || balance is! num) return result;
    await _saveProfile(profile.copyWith(walletBalance: balance.toDouble()));
    return {
      'success': true,
      'message': 'Added ₹${amount.toStringAsFixed(0)} to your wallet. New balance: ₹${balance.toStringAsFixed(2)}',
    };
  }

  Future<void> _saveProfile(UserProfile updated) async {
    _userProfile = updated;
    notifyListeners();
    await CacheService.instance.putJson('user_profile', updated.toJson());
  }

  /// Delete Account. Signs out only once the server confirms it.
  Future<bool> deleteAccount() async {
    final profile = _userProfile;
    if (profile == null) return false;
    final result = await ApiService.instance.deleteCustomer(profile.id);
    if (result['success'] != true) return false;
    await signOut();
    return true;
  }

  /// Sign out cleanly and wipe all cart and wishlist items from memory and cache
  Future<void> signOut({dynamic cartProvider, dynamic wishlistProvider}) async {
    await ApiService.instance.logout();
    await SupabaseService.instance.signOut();
    await CacheService.instance.deleteKey('user_profile');
    await CacheService.instance.deleteKey('reevibes_user_cart');
    await CacheService.instance.deleteKey('reevibes_user_wishlist');

    try {
      if (cartProvider != null) cartProvider.clearSession();
    } catch (_) {}
    try {
      if (wishlistProvider != null) wishlistProvider.clearSession();
    } catch (_) {}

    _userProfile = null;
    _status = AuthStatus.unauthenticated;
    await HapticService.instance.lightTap();
    notifyListeners();
  }
}
