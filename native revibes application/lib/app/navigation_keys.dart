import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/repositories/services.dart';

/// Phones with Back, Home and Recents keys draw them over the app. This keeps a white or black strip for them, as the
/// theme asks, and everything else above it: pages, sheets, dialogs and messages. Phones that are used with gestures
/// have only a thin line there, so the app reaches the edge.
class NavigationKeys extends ConsumerStatefulWidget {
  const NavigationKeys({super.key, required this.child});

  final Widget child;

  @override
  ConsumerState<NavigationKeys> createState() => _NavigationKeysState();
}

class _NavigationKeysState extends ConsumerState<NavigationKeys> with WidgetsBindingObserver {
  /// Until the phone has answered: keys are usually 48 high, the line for gestures at most 32.
  static const double _smallestKeys = 36;

  bool? _hasKeys;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) => _ask());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Someone can switch between keys and gestures while the app is open.
  @override
  void didChangeMetrics() => unawaited(_ask());

  Future<void> _ask() async {
    final hasKeys = await ref.read(phoneScreenProvider).hasKeys();
    if (mounted && hasKeys != _hasKeys) setState(() => _hasKeys = hasKeys);
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final keys = media.viewPadding.bottom;
    // The frame stays the same either way, so that changing it does not start the app again.
    final strip = (_hasKeys ?? keys >= _smallestKeys) ? keys : 0.0;
    return ColoredBox(
      color: Theme.of(context).brightness == Brightness.dark ? Colors.black : Colors.white,
      child: Padding(
        padding: EdgeInsets.only(bottom: strip),
        child: MediaQuery(
          data: strip == 0
              ? media
              : media.copyWith(
                  padding: media.padding.copyWith(bottom: 0),
                  viewPadding: media.viewPadding.copyWith(bottom: 0),
                  // The keyboard is measured from the edge of the screen, the app now ends above the keys.
                  viewInsets: media.viewInsets.copyWith(bottom: max(0, media.viewInsets.bottom - strip)),
                ),
          child: widget.child,
        ),
      ),
    );
  }
}
