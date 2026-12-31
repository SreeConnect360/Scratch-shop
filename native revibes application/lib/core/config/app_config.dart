import 'package:firebase_core/firebase_core.dart';

/// Public addresses and identifiers. None of these are secrets: the website shows the same ones to every visitor.
/// Private keys stay on the server.
abstract final class AppConfig {
  /// Another copy can be used with: flutter run --dart-define-from-file=.env.json
  static const String apiUrl = String.fromEnvironment('API_URL', defaultValue: 'https://api.reevibes.com');
  static const String siteUrl = String.fromEnvironment('SITE_URL', defaultValue: 'https://reevibes.com');

  static const String databaseUrl = 'https://rofhcjedmviwzysipmav.supabase.co/rest/v1';

  /// Lets an app read the public shop. Row rules in the database decide everything else.
  static const String databasePublicKey =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJvZmhjamVkbXZpd3p5c2lwbWF2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMyNDIxODYsImV4cCI6MjA5ODgxODE4Nn0.t-qUdbcR7y_M_2FzTuyN2fZyZswKuyvD4p931he3WyA';

  /// The public half of the Razorpay key. The secret half is only on the server.
  static const String razorpayKeyId = String.fromEnvironment('RAZORPAY_KEY_ID', defaultValue: 'rzp_live_TD6rmV4Xstddju');

  /// The website's Google client. Google signs a proof for it that our server checks.
  static const String googleServerClientId =
      '855678728689-s70vh2t24a6c7m48506416qcqt9htgfc.apps.googleusercontent.com';

  static const FirebaseOptions firebase = FirebaseOptions(
    apiKey: 'AIzaSyDMWI57W3cg8C68reC6MWeJf8QCNQR_Ww4',
    appId: '1:855678728689:android:ed9c6efe7337afd290ac50',
    messagingSenderId: '855678728689',
    projectId: 'sreevibes',
    storageBucket: 'sreevibes.firebasestorage.app',
  );

  /// Where shoppers write to, as on the website, unless the admin gives another address for the footer.
  static const String contactEmail = 'reevibes05@gmail.com';
}
