import 'package:flutter/material.dart';

import '../app_config.dart';

class OfflineView extends StatelessWidget {
  const OfflineView({super.key, required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => ColoredBox(
        color: AppConfig.dark,
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(32),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.wifi_off_rounded, color: AppConfig.gold, size: 56),
                const SizedBox(height: 24),
                const Text(
                  'No connection',
                  style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Check your internet. The shop opens by itself when you are back online.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Colors.white70, fontSize: 16, height: 1.5),
                ),
                const SizedBox(height: 28),
                FilledButton(
                  onPressed: onRetry,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppConfig.gold,
                    foregroundColor: Colors.black,
                    minimumSize: const Size(160, 48),
                  ),
                  child: const Text('Try again'),
                ),
              ],
            ),
          ),
        ),
      );
}
