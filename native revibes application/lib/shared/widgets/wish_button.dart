import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../data/models/product.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/session.dart';
import '../animations/press_scale.dart';
import 'messages.dart';

/// The heart. It needs an account, so a guest is asked to sign in.
class WishButton extends ConsumerWidget {
  const WishButton(this.product, {super.key, this.isSmall = false});

  final Product product;
  final bool isSmall;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isWished = ref.watch(customerProvider.select((account) => account.wishlist.contains(product.id)));
    return PressScale(
      scale: .8,
      label: isWished ? 'Remove ${product.name} from wishlist' : 'Add ${product.name} to wishlist',
      onTap: () => _toggle(context, ref),
      child: Padding(
        padding: EdgeInsets.all(isSmall ? 6 : 0),
        child: Container(
          width: isSmall ? 32 : 44,
          height: isSmall ? 32 : 44,
          decoration: BoxDecoration(shape: BoxShape.circle, color: context.brand.background.withValues(alpha: .88)),
          child: TweenAnimationBuilder<double>(
            key: ValueKey(isWished),
            tween: Tween(begin: isWished ? .4 : 1, end: 1),
            duration: Motion.slow,
            curve: Curves.elasticOut,
            builder: (_, scale, child) => Transform.scale(scale: scale, child: child),
            child: Icon(isWished ? Icons.favorite_rounded : Icons.favorite_border_rounded, size: isSmall ? 16 : 21, color: isWished ? Gold.base : context.brand.ink),
          ),
        ),
      ),
    );
  }

  Future<void> _toggle(BuildContext context, WidgetRef ref) async {
    if (ref.read(sessionProvider) == null) {
      showMessage(context, 'Sign in to keep a wishlist.', action: 'Sign in', onAction: () => context.openPage('/login'));
      return;
    }
    if (ref.read(customerProvider).wishlist.contains(product.id)) {
      final isSure = await askToConfirm(context, title: 'Remove from your wishlist?', text: '${product.name} will no longer be saved in your wishlist.', confirm: 'Remove');
      if (!isSure || !context.mounted) return;
    }
    unawaited(HapticFeedback.lightImpact());
    ref.read(customerProvider.notifier).toggleWish(product.id);
  }
}
