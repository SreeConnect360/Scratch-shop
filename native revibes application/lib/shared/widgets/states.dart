import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../core/errors/app_problem.dart';
import '../../data/models/product.dart';
import '../../data/repositories/catalog.dart';
import '../animations/reveal.dart';
import 'buttons.dart';
import 'product_rail.dart';

/// An icon, what happened and the one thing to do next.
class Notice extends StatelessWidget {
  const Notice({super.key, required this.icon, required this.title, required this.text, this.button, this.onPressed, this.second, this.onSecond});

  final IconData icon;
  final String title;
  final String text;
  final String? button;
  final VoidCallback? onPressed;
  final String? second;
  final VoidCallback? onSecond;

  @override
  Widget build(BuildContext context) => Reveal(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(28, 48, 28, 32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 82,
                height: 82,
                decoration: BoxDecoration(shape: BoxShape.circle, color: Gold.base.withValues(alpha: .1), border: Border.all(color: Gold.base.withValues(alpha: .35))),
                child: Icon(icon, size: 34, color: Gold.base),
              ),
              const SizedBox(height: 22),
              Text(title, textAlign: TextAlign.center, style: context.texts.headlineSmall),
              const SizedBox(height: 10),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 340),
                child: Text(text, textAlign: TextAlign.center, style: context.texts.bodyMedium?.copyWith(color: context.brand.muted)),
              ),
              if (button != null) ...[const SizedBox(height: 24), GoldButton(label: button!, onPressed: onPressed)],
              if (second != null) ...[const SizedBox(height: 6), TextLink(label: second!, onPressed: onSecond)],
            ],
          ),
        ),
      );
}

/// Nothing could be loaded and nothing is saved from before.
class ProblemNotice extends StatelessWidget {
  const ProblemNotice(this.problem, {super.key, required this.onRetry});

  final AppProblem problem;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => problem.isOffline
      ? Notice(
          icon: Icons.wifi_off_rounded,
          title: 'Oops! No connection',
          text: 'This page needs the internet the first time. Check your Wi-Fi or mobile data and try again.',
          button: 'Try again',
          onPressed: onRetry,
        )
      : Notice(icon: Icons.sentiment_dissatisfied_rounded, title: 'Oops! That did not work', text: problem.message, button: 'Try again', onPressed: onRetry);
}

/// Empty bag, wishlist or orders: one clear next step, then pieces that can be bought right now.
class EmptyNotice extends ConsumerWidget {
  const EmptyNotice({super.key, required this.icon, required this.title, required this.text});

  static const int _suggestions = 6;

  final IconData icon;
  final String title;
  final String text;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final List<Product> inStock = ref.watch(catalogProvider).listed.where((product) => !product.isSoldOut).take(_suggestions).toList();
    return ListView(
      padding: const EdgeInsets.only(bottom: 32),
      children: [
        Notice(icon: icon, title: title, text: text, button: 'Browse all pieces', onPressed: () => context.openPage('/browse')),
        if (inStock.isNotEmpty) ProductRail(eyebrow: 'In stock now', title: 'Ready to order', products: inStock, from: 'empty-$title'),
      ],
    );
  }
}

/// Shown on members' pages while signed out. Signing in returns to the same page.
class SignInNotice extends StatelessWidget {
  const SignInNotice({super.key, required this.icon, required this.title, required this.text});

  final IconData icon;
  final String title;
  final String text;

  @override
  Widget build(BuildContext context) => Center(
        child: SingleChildScrollView(
          child: Notice(
            icon: icon,
            title: title,
            text: text,
            button: 'Sign in',
            onPressed: () => context.openPage('/login'),
            second: 'Create account',
            onSecond: () => context.openPage('/register'),
          ),
        ),
      );
}

/// A thin line that says the shop shown is the one from the last visit.
class OfflineBar extends ConsumerWidget {
  const OfflineBar({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isOnline = ref.watch(reachableProvider);
    return AnimatedSize(
      duration: Motion.base,
      curve: Motion.enter,
      child: isOnline
          ? const SizedBox(width: double.infinity)
          : Semantics(
              liveRegion: true,
              child: Container(
                width: double.infinity,
                color: const Color(0xFF7C2D12),
                padding: const EdgeInsets.symmetric(horizontal: pageMargin, vertical: 8),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(Icons.wifi_off_rounded, size: 16, color: Colors.white),
                    const SizedBox(width: 8),
                    Flexible(child: Text('Oops! No internet connection. Showing what we saved.', style: context.texts.labelMedium?.copyWith(color: Colors.white))),
                  ],
                ),
              ),
            ),
    );
  }
}
