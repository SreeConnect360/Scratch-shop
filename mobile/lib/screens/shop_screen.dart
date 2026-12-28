import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../app_config.dart';
import '../services/google_account.dart';
import '../services/notifications.dart';
import '../services/opened_links.dart';
import '../services/payment.dart';
import '../services/photo_source.dart';
import '../services/shop_bridge.dart';
import '../shop_links.dart';
import 'document_screen.dart';
import 'offline_view.dart';

/// The shop: reevibes.com with the phone's own sign-in, payments, photos, location and notifications.
class ShopScreen extends StatefulWidget {
  const ShopScreen({super.key});

  @override
  State<ShopScreen> createState() => _ShopScreenState();
}

class _ShopScreenState extends State<ShopScreen> {
  /// The start screen never stays longer than this, however slow the page is.
  static const Duration _longestStart = Duration(seconds: 20);
  static const Duration _fade = Duration(milliseconds: 250);

  final ShopLinks _links = ShopLinks(AppConfig.shop);
  final Notifications _notifications = Notifications();
  final GoogleAccount _google = GoogleAccount();
  final Payment _payment = Payment();
  final PhotoSource _photos = PhotoSource();
  late final WebViewController _page;
  late final ShopBridge _bridge;
  StreamSubscription<List<ConnectivityResult>>? _connection;
  Timer? _startLimit;
  bool _isFirstFrameHeld = true;
  bool _hasStarted = false;
  bool _isOffline = false;
  bool _isDark = false;

  @override
  void initState() {
    super.initState();
    _bridge = ShopBridge(handlers: _handlers, runInPage: _runInShop);
    _page = _createPage();
    _startLimit = Timer(_longestStart, _showShop);
    _connection = Connectivity().onConnectivityChanged.listen((networks) {
      if (_isOffline && !networks.contains(ConnectivityResult.none)) _retry();
    });
    unawaited(_openFirstPage());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Android keeps showing its own start screen until our copy of the logo can follow without a gap.
    unawaited(precacheImage(_StartScreen.logo, context).whenComplete(_showFirstFrame));
  }

  void _showFirstFrame() {
    if (_isFirstFrameHeld) WidgetsBinding.instance.allowFirstFrame();
    _isFirstFrameHeld = false;
  }

  @override
  void dispose() {
    _startLimit?.cancel();
    unawaited(_connection?.cancel());
    super.dispose();
  }

  Map<String, ShopRequestHandler> get _handlers => {
        'theme': (theme) async => _followTheme(isDark: theme != 'light'),
        'tap': (_) => HapticFeedback.selectionClick(),
        'googleSignIn': (_) => _google.choose(),
        'pay': _payment.collect,
        'pushStatus': (_) => _notifications.status(),
        'allowPush': (_) => _notifications.allow(),
        'share': _share,
        'showDocument': _showDocument,
      };

  WebViewController _createPage() {
    final page = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(AppConfig.light)
      ..enableZoom(false)
      ..addJavaScriptChannel(ShopBridge.channel, onMessageReceived: (message) => _bridge.receive(message.message))
      ..setNavigationDelegate(NavigationDelegate(
        onNavigationRequest: _decide,
        onPageFinished: (_) => _showShop(),
        onWebResourceError: (error) {
          if (error.isForMainFrame ?? false) setState(() => _isOffline = true);
        },
      ));
    final android = page.platform;
    if (android is AndroidWebViewController) {
      android
        ..setTextZoom(100)
        ..setOnShowFileSelector((wanted) => _photos.pick(context, wanted))
        ..setGeolocationPermissionsPromptCallbacks(onShowPrompt: _allowLocation);
    }
    return page;
  }

  Future<void> _openFirstPage() async {
    final opened = await OpenedLinks().listen(_open);
    await _page.loadRequest(_links.pageFor(opened));
    await _notifications.listen(_open);
  }

  void _open(String link) => unawaited(_page.loadRequest(_links.pageFor(link)));

  NavigationDecision _decide(NavigationRequest request) {
    final address = Uri.tryParse(request.url);
    if (address == null) return NavigationDecision.prevent;
    if (_links.contains(address)) return NavigationDecision.navigate;
    if (_links.isGoogleSignIn(address)) {
      _askToReopen();
      return NavigationDecision.prevent;
    }
    unawaited(_openElsewhere(address));
    return NavigationDecision.prevent;
  }

  /// Only a page older than this app still sends people to Google's website.
  void _askToReopen() {
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
      content: Text('Please close the app and open it again, then continue with Google.'),
    ));
  }

  Future<void> _openElsewhere(Uri address) async {
    try {
      await launchUrl(address, mode: LaunchMode.externalApplication);
    } on PlatformException catch (error) {
      debugPrint('No app opens ${address.scheme}: $error');
    }
  }

  Future<void> _runInShop(String script) async {
    final current = Uri.tryParse(await _page.currentUrl() ?? '');
    if (current != null && _links.contains(current)) await _page.runJavaScript(script);
  }

  /// Asked only when the customer taps "Use my location".
  Future<GeolocationPermissionsResponse> _allowLocation(GeolocationPermissionsRequestParams request) async {
    final asking = Uri.tryParse(request.origin);
    final isShop = asking != null && _links.contains(asking);
    final isAllowed = isShop && await Permission.locationWhenInUse.request().isGranted;
    return GeolocationPermissionsResponse(allow: isAllowed, retain: false);
  }

  Future<Object?> _share(Object? input) async {
    if (input case {'text': final String text}) {
      await Share.share(text, subject: input['title']?.toString());
    }
    return null;
  }

  Future<Object?> _showDocument(Object? input) async {
    if (input case {'title': final String title, 'html': final String html}) {
      if (!mounted) return null;
      unawaited(Navigator.of(context).push(
        MaterialPageRoute<void>(builder: (_) => DocumentScreen(title: title, html: html)),
      ));
    }
    return null;
  }

  void _followTheme({required bool isDark}) {
    if (!mounted) return;
    setState(() => _isDark = isDark);
    _showShop();
  }

  void _showShop() {
    if (_hasStarted || !mounted) return;
    _startLimit?.cancel();
    setState(() => _hasStarted = true);
    unawaited(_notifications.askOnce());
  }

  void _retry() {
    setState(() => _isOffline = false);
    unawaited(_page.reload());
  }

  /// Closes an open window of the shop first, then goes back a page, and leaves the app from the first page.
  Future<void> _goBack() async {
    if (_hasStarted && !_isOffline && await _closedWindow()) return;
    if (await _page.canGoBack()) {
      await _page.goBack();
    } else {
      await SystemNavigator.pop();
    }
  }

  Future<bool> _closedWindow() async {
    try {
      return '${await _page.runJavaScriptReturningResult('window.__reevibesBack?.() === true')}' == 'true';
    } on PlatformException catch (error) {
      debugPrint('The page did not answer the back button: $error');
      return false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final edge = _hasStarted && (_isDark || _isOffline) ? AppConfig.dark : AppConfig.light;
    final icons = edge == AppConfig.dark ? Brightness.light : Brightness.dark;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) unawaited(_goBack());
      },
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle(
          statusBarColor: Colors.transparent,
          systemNavigationBarColor: edge,
          statusBarIconBrightness: icons,
          systemNavigationBarIconBrightness: icons,
        ),
        child: Scaffold(
          backgroundColor: edge,
          body: Stack(
            fit: StackFit.expand,
            children: [
              SafeArea(child: WebViewWidget(controller: _page)),
              if (_isOffline) OfflineView(onRetry: _retry),
              IgnorePointer(
                ignoring: _hasStarted,
                child: AnimatedOpacity(
                  opacity: _hasStarted ? 0 : 1,
                  duration: _fade,
                  child: const _StartScreen(),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Continues Android's start screen, so the logo does not move or blink while the shop loads.
class _StartScreen extends StatelessWidget {
  const _StartScreen();

  static const AssetImage logo = AssetImage('assets/images/start_logo.png');
  static const double _logoSize = 288;
  static const double _lineWidth = 120;

  @override
  Widget build(BuildContext context) => const ColoredBox(
        color: AppConfig.light,
        child: Stack(
          alignment: Alignment.center,
          children: [
            Image(image: logo, width: _logoSize, height: _logoSize),
            Align(
              alignment: Alignment(0, 0.4),
              child: SizedBox(
                width: _lineWidth,
                child: LinearProgressIndicator(minHeight: 2, color: AppConfig.gold, backgroundColor: Colors.black12),
              ),
            ),
          ],
        ),
      );
}
