import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../core/utils/format.dart';
import '../../data/repositories/catalog.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/session.dart';
import '../../shared/widgets/page_frame.dart';
import '../../shared/widgets/product_grid.dart';
import '../../shared/widgets/skeletons.dart';
import '../../shared/widgets/states.dart';
import '../home/bottom_bar.dart';

class WishlistPage extends ConsumerWidget {
  const WishlistPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => PageFrame(title: 'Wishlist', bottom: const ShopBottomBar(current: null), child: _body(context, ref));

  Widget _body(BuildContext context, WidgetRef ref) {
    if (ref.watch(sessionProvider) == null) {
      return const SignInNotice(icon: Icons.favorite_border_rounded, title: 'Save what you love', text: 'Sign in to keep a wishlist. You see the same one on the website.');
    }
    final catalog = ref.watch(catalogProvider);
    final ids = ref.watch(customerProvider.select((account) => account.wishlist));
    if (catalog.isEmpty && ids.isNotEmpty) {
      final problem = catalog.problem;
      return problem != null && !catalog.isLoading ? Center(child: SingleChildScrollView(child: ProblemNotice(problem, onRetry: ref.read(catalogProvider.notifier).refresh))) : const GridSkeleton();
    }
    final byId = {for (final product in catalog.listed) product.id: product};
    final products = [for (final id in ids) ?byId[id]];
    if (products.isEmpty) return const EmptyNotice(icon: Icons.favorite_border_rounded, title: 'Your wishlist is empty', text: 'Tap the heart on a piece to keep it here.');
    return RefreshIndicator(
      onRefresh: () => Future.wait([ref.read(customerProvider.notifier).refresh(), ref.read(catalogProvider.notifier).refresh()]),
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(pageMargin, 4, pageMargin, 12),
            sliver: SliverToBoxAdapter(child: Text(countOf(products.length, 'piece'), style: context.texts.bodySmall)),
          ),
          SliverProductGrid(products: products, from: 'wishlist'),
          const SliverToBoxAdapter(child: SizedBox(height: 28)),
        ],
      ),
    );
  }
}
