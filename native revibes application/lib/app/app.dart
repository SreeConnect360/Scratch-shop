import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:permission_handler/permission_handler.dart';

import '../core/storage/secure_store.dart';
import '../core/errors/app_problem.dart';
import '../data/models/session.dart';
import '../data/repositories/catalog.dart';
import '../data/repositories/customer.dart';
import '../data/repositories/feed.dart';
import '../data/repositories/orders.dart';
import '../data/repositories/preferences.dart';
import '../data/repositories/providers.dart';
import '../data/repositories/services.dart';
import '../data/repositories/session.dart';
import '../features/splash/splash_overlay.dart';
import '../shared/widgets/messages.dart';
import '../shared/widgets/photo.dart';
import 'navigation.dart';
import 'navigation_keys.dart';
import 'router.dart';
import 'theme/app_theme.dart';
import 'window.dart';

/// The whole app: theme, pages, and what has to happen whichever page is open.
class ShopApp extends ConsumerStatefulWidget {
  const ShopApp({super.key, this.start = '/', this.hasSplash = true});

  final String start;
  final bool hasSplash;

  @override
  ConsumerState<ShopApp> createState() => _ShopAppState();
}

class _ShopAppState extends ConsumerState<ShopApp> {
  /// While the shop can't be reached, it is tried this often.
  static const Duration _retryEvery = Duration(seconds: 20);

  /// Every 3 minutes.
  static const int _refreshAtTick = 9;
  static const Duration _freshFor = Duration(seconds: 20);
  /// Larger system text is followed up to here; beyond it, prices and sizes no longer fit their cards.
  static const double _largestText = 1.35;

  late final GoRouter _router = buildRouter(start: widget.start);
  late final AppLifecycleListener _lifecycle;
  Timer? _timer;
  DateTime _refreshedAt = DateTime.fromMillisecondsSinceEpoch(0);
  bool _isStarted = false;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onResume: _comeBack, onPause: () => _timer?.cancel());
    _startTimer();
    // The first picture comes first; the network follows.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _refresh();
      unawaited(_listenToPhone());
      if (!widget.hasSplash) _start();
    });
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    _timer?.cancel();
    _router.dispose();
    super.dispose();
  }

  void _startTimer() {
    _timer?.cancel();
    _timer = Timer.periodic(_retryEvery, (timer) {
      if (!ref.read(reachableProvider) || timer.tick % _refreshAtTick == 0) _refresh();
    });
  }

  void _comeBack() {
    _startTimer();
    unawaited(ref.read(onlineProvider.notifier).check());
    // Closing the camera or a payment also counts as coming back.
    if (DateTime.now().difference(_refreshedAt) > _freshFor) _refresh();
  }

  void _refresh() {
    _refreshedAt = DateTime.now();
    unawaited(ref.read(catalogProvider.notifier).refresh());
    if (ref.read(sessionProvider) == null) return;
    unawaited(ref.read(customerProvider.notifier).refresh());
    unawaited(ref.read(feedStateProvider.notifier).refresh());
    unawaited(_recoverPaidOrder());
  }

  /// An order that was paid when the connection broke.
  Future<void> _recoverPaidOrder() async {
    final order = await ref.read(orderDeskProvider).recover();
    if (order == null) return;
    unawaited(ref.read(ordersProvider.notifier).refresh());
    showMessage(null, 'Your paid order is recorded.', action: 'View', onAction: () => _open('/orders/${Uri.encodeComponent(order.id)}'));
  }

  // ---- links and messages from outside ----

  Future<void> _listenToPhone() async {
    final link = await ref.read(openedLinksProvider).listen(_openLink);
    if (link != null) _openLink(link);
    await ref.read(pushMessagesProvider).listen(onOpen: _openLink, onArrive: () => unawaited(ref.read(feedStateProvider.notifier).refresh()));
    if (ref.read(sessionProvider) != null) await _registerPush();
  }

  void _openLink(String link) => unawaited(navigatorKey.currentContext?.openLink(link));
  void _open(String page) => navigatorKey.currentContext?.openPage(page);

  // ---- notifications ----

  /// After the start screen, so the question does not cover it.
  void _start() {
    _isStarted = true;
    unawaited(_askForNotifications());
  }

  /// Android shows its question at most twice; after that this answers at once without one.
  Future<void> _askForNotifications() async {
    try {
      final push = ref.read(pushMessagesProvider);
      final status = await push.permission;
      if (status.isDenied) await push.ask();
      if (ref.read(sessionProvider) != null) await _registerPush();
    } on PlatformException catch (error) {
      // Another question is open, or the phone has no such permission.
      debugPrint('Notification question: ${error.code}');
    } on MissingPluginException {
      debugPrint('Notifications are not available here.');
    }
  }

  /// Tells the server where this customer's order news can be sent.
  Future<void> _registerPush() async {
    final session = ref.read(sessionProvider);
    final address = await ref.read(pushMessagesProvider).address();
    if (address == null || session == null || !identical(session, ref.read(sessionProvider))) return;
    try {
      await ref.read(apiProvider).post('/api/push/devices', {'token': address});
      await ref.read(secureStoreProvider).write(SecureStore.pushToken, address);
    } on AppProblem catch (problem) {
      debugPrint('This phone will be registered for notifications later: ${problem.message}');
    }
  }

  void _onSession(Session? before, Session? now) {
    if (now != null && before?.userId != now.userId) {
      unawaited(ref.read(feedStateProvider.notifier).refresh());
      unawaited(ref.read(ordersProvider.notifier).refresh());
      if (_isStarted) unawaited(_askForNotifications());
    }
    if (now == null) {
      // Brings both up to date here, before a covered page asks for them while it is drawn.
      ref
        ..read(ordersProvider)
        ..read(feedProvider);
    }
    if (now == null && before != null) unawaited(ref.read(googleAccountProvider).forget());
  }

  @override
  Widget build(BuildContext context) {
    ref
      ..listen<Session?>(sessionProvider, _onSession)
      ..listen(onlineProvider, (was, isOnline) {
        if (isOnline && was == false) _refresh();
      })
      ..listen(reachableProvider, (was, isReachable) {
        if (isReachable && was == false) retryPhotos();
      })
      ..listen(endedSessionsProvider, (_, _) => showMessage(null, 'Your session has ended. Please sign in again.', action: 'Sign in', onAction: () => _open('/login'), isProblem: true));

    return MaterialApp.router(
      title: 'ReeVibes',
      debugShowCheckedModeBanner: false,
      scaffoldMessengerKey: messengerKey,
      routerConfig: _router,
      theme: buildTheme(Brightness.light),
      darkTheme: buildTheme(Brightness.dark),
      themeMode: ref.watch(themeProvider),
      scrollBehavior: const EveryPointerScrolls(),
      builder: (context, page) {
        final framed = AnnotatedRegion<SystemUiOverlayStyle>(
          value: overlayFor(Theme.of(context).brightness),
          child: NavigationKeys(
            child: MediaQuery.withClampedTextScaling(
              maxScaleFactor: _largestText,
              child: WindowShape.measure(
                // On a keyboard, Escape is the way back: out of a sheet or question first, then to the page before.
                child: CallbackShortcuts(bindings: {const SingleActivator(LogicalKeyboardKey.escape): () => unawaited(navigatorKey.currentState?.maybePop())}, child: page!),
              ),
            ),
          ),
        );
        return widget.hasSplash ? SplashOverlay(onDone: _start, child: framed) : framed;
      },
    );
  }
}
