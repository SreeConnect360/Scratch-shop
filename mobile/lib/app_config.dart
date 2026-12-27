import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';

/// Public addresses and identifiers. None of these are secrets.
abstract final class AppConfig {
  /// Point it at a test copy with: flutter run --dart-define=SHOP_URL=http://10.0.2.2:8080
  static final Uri shop = Uri.parse(const String.fromEnvironment('SHOP_URL', defaultValue: 'https://reevibes.com'));

  /// The website's Google client. Google then signs a proof that our server accepts.
  static const String googleServerClientId =
      '855678728689-s70vh2t24a6c7m48506416qcqt9htgfc.apps.googleusercontent.com';

  static const FirebaseOptions firebase = FirebaseOptions(
    apiKey: 'AIzaSyDMWI57W3cg8C68reC6MWeJf8QCNQR_Ww4',
    appId: '1:855678728689:android:ed9c6efe7337afd290ac50',
    messagingSenderId: '855678728689',
    projectId: 'sreevibes',
    storageBucket: 'sreevibes.firebasestorage.app',
  );

  static const Color dark = Color(0xFF0A0A0A);
  static const Color light = Color(0xFFF9FAFB);
  static const Color gold = Color(0xFFD4AF37);
}
