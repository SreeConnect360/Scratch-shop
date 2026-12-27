import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:permission_handler/permission_handler.dart';

import '../app_config.dart';

/// Shop messages on this phone. While the app is closed Android shows them itself.
class Notifications {
  static const AndroidNotificationChannel _channel = AndroidNotificationChannel(
    'reevibes_updates', // The server sends to this channel.
    'Orders and offers',
    description: 'Where your order is, new pieces, coupons and price drops',
    importance: Importance.high,
  );
  static const Duration _tokenWait = Duration(seconds: 15);

  final FlutterLocalNotificationsPlugin _tray = FlutterLocalNotificationsPlugin();
  late final Future<bool> _isReady = _start();
  void Function(String link)? _onOpen;

  /// [onOpen] gets the shop page of a tapped message, also of the one that started the app.
  Future<void> listen(void Function(String link) onOpen) async {
    _onOpen = onOpen;
    await _isReady;
  }

  Future<bool> _start() async {
    try {
      await _tray.initialize(
        const InitializationSettings(android: AndroidInitializationSettings('ic_notification')),
        onDidReceiveNotificationResponse: (tapped) => _open(tapped.payload),
      );
      await _tray
          .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
          ?.createNotificationChannel(_channel);
      final launch = await _tray.getNotificationAppLaunchDetails();
      if (launch?.didNotificationLaunchApp ?? false) _open(launch?.notificationResponse?.payload);

      if (Firebase.apps.isEmpty) await Firebase.initializeApp(options: AppConfig.firebase);
      FirebaseMessaging.onMessage.listen((message) => unawaited(_show(message)));
      FirebaseMessaging.onMessageOpenedApp.listen((message) => _open(message.data['link']));
      _open((await FirebaseMessaging.instance.getInitialMessage())?.data['link']);
      return true;
    } on Exception catch (error) {
      debugPrint('Notifications could not start: $error');
      return false;
    }
  }

  void _open(Object? link) {
    if (link is String && link.isNotEmpty) _onOpen?.call(link);
  }

  Future<void> _show(RemoteMessage message) async {
    final shown = message.notification;
    if (shown == null) return;
    await _tray.show(
      message.messageId.hashCode & 0x7fffffff,
      shown.title,
      shown.body,
      NotificationDetails(
        android: AndroidNotificationDetails(
          _channel.id,
          _channel.name,
          channelDescription: _channel.description,
          importance: Importance.high,
          priority: Priority.high,
          color: AppConfig.gold,
          styleInformation: BigTextStyleInformation(shown.body ?? ''),
        ),
      ),
      payload: message.data['link']?.toString(),
    );
  }

  /// The one question the app asks by itself. Android shows it once; later calls answer at once.
  Future<void> askOnce() async {
    final status = await Permission.notification.status;
    if (status.isDenied) await Permission.notification.request();
  }

  /// Asked from the bell. After a refusal only the phone's settings can allow messages again.
  Future<Map<String, Object?>> allow() async {
    final status = await Permission.notification.request();
    if (status.isPermanentlyDenied) await openAppSettings();
    return this.status();
  }

  Future<Map<String, Object?>> status() async {
    final isAllowed = await Permission.notification.isGranted;
    return {'isAllowed': isAllowed, 'token': isAllowed ? await _token() : null};
  }

  Future<String?> _token() async {
    if (!await _isReady) return null;
    try {
      return await FirebaseMessaging.instance.getToken().timeout(_tokenWait);
    } on Exception catch (error) {
      debugPrint('This phone has no notification address yet: $error');
      return null;
    }
  }
}
