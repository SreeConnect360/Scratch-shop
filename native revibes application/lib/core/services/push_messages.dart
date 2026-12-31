import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:permission_handler/permission_handler.dart';

import '../config/app_config.dart';

/// Shop messages on this phone. While the app is closed Android shows them itself.
class PushMessages {
  static const AndroidNotificationChannel _channel = AndroidNotificationChannel(
    'reevibes_updates', // The server sends to this channel.
    'Orders and offers',
    description: 'Where your order is, new pieces, coupons and price drops',
    importance: Importance.high,
  );
  static const Duration _addressWait = Duration(seconds: 15);
  static const int _largestId = 0x7fffffff;

  final FlutterLocalNotificationsPlugin _tray = FlutterLocalNotificationsPlugin();
  late final Future<bool> _isReady = _start();
  void Function(String link)? _onOpen;
  void Function()? _onArrive;

  /// [onOpen] gets the shop page of a tapped message, also of the one that started the app.
  Future<void> listen({required void Function(String link) onOpen, required void Function() onArrive}) async {
    _onOpen = onOpen;
    _onArrive = onArrive;
    await _isReady;
  }

  Future<bool> _start() async {
    try {
      await _tray.initialize(
        settings: const InitializationSettings(android: AndroidInitializationSettings('ic_notification')),
        onDidReceiveNotificationResponse: (tapped) => _open(tapped.payload),
      );
      await _tray.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()?.createNotificationChannel(_channel);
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

  /// Android shows nothing by itself while the app is open.
  Future<void> _show(RemoteMessage message) async {
    _onArrive?.call();
    final shown = message.notification;
    if (shown == null) return;
    await _tray.show(
      id: message.messageId.hashCode & _largestId,
      title: shown.title,
      body: shown.body,
      notificationDetails: NotificationDetails(
        android: AndroidNotificationDetails(
          _channel.id,
          _channel.name,
          channelDescription: _channel.description,
          importance: Importance.high,
          priority: Priority.high,
          styleInformation: BigTextStyleInformation(shown.body ?? ''),
        ),
      ),
      payload: message.data['link']?.toString(),
    );
  }

  Future<PermissionStatus> get permission => Permission.notification.status;

  /// Android's own question. After two refusals only the phone's settings can allow messages again.
  Future<PermissionStatus> ask() => Permission.notification.request();

  /// Where Firebase reaches this phone, or null when it can't.
  Future<String?> address() async {
    if (!await _isReady || !(await permission).isGranted) return null;
    try {
      // Our server sends to tokens; Firebase's newer installation ids would not reach this phone.
      // ignore: deprecated_member_use
      return await FirebaseMessaging.instance.getToken().timeout(_addressWait);
    } on Exception catch (error) {
      debugPrint('This phone has no notification address yet: $error');
      return null;
    }
  }
}
