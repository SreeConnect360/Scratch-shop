import 'dart:async';

import 'package:flutter/widgets.dart';

/// Refreshes when a page opens and then again and again, but only while the app is in front.
class KeepFresh extends StatefulWidget {
  const KeepFresh({super.key, required this.every, required this.onRefresh, required this.child});

  final Duration every;
  final Future<void> Function() onRefresh;
  final Widget child;

  @override
  State<KeepFresh> createState() => _KeepFreshState();
}

class _KeepFreshState extends State<KeepFresh> {
  late final Timer _clock;

  @override
  void initState() {
    super.initState();
    _clock = Timer.periodic(widget.every, (_) {
      final state = WidgetsBinding.instance.lifecycleState;
      if (state == null || state == AppLifecycleState.resumed) unawaited(widget.onRefresh());
    });
    WidgetsBinding.instance.addPostFrameCallback((_) => unawaited(widget.onRefresh()));
  }

  @override
  void dispose() {
    _clock.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
