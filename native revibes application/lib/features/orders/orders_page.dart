import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../app/window.dart';
import '../../core/utils/format.dart';
import '../../data/models/order.dart';
import '../../data/repositories/orders.dart';
import '../../data/repositories/session.dart';
import '../../shared/animations/reveal.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/page_frame.dart';
import '../../shared/widgets/photo.dart';
import '../../shared/widgets/skeletons.dart';
import '../../shared/widgets/star_picker.dart';
import '../../shared/widgets/states.dart';
import '../home/shell.dart';
import '../reviews/review_sheet.dart';
import 'keep_fresh.dart';
import 'order_page.dart';

class OrdersPage extends ConsumerStatefulWidget {
  const OrdersPage({super.key});

  @override
  ConsumerState<OrdersPage> createState() => _OrdersPageState();
}

class _OrdersPageState extends ConsumerState<OrdersPage> {
  static const Duration _every = Duration(seconds: 30);

  static const double _listWidth = 380;
  static const double _narrowList = 264;

  /// Below this width of the window the details need more of it than the list.
  static const double _roomy = 820;

  /// The order beside the list in a wide window.
  String? _open;

  @override
  Widget build(BuildContext context) => PageFrame(
        title: 'My orders',
        actions: [TextLink(label: 'Returns', onPressed: () => context.openPage('/my-returns')), const SizedBox(width: 10)],
        tab: ShopTab.account,
        hasBar: true,
        child: _body(context),
      );

  Widget _body(BuildContext context) {
    if (ref.watch(sessionProvider) == null) {
      return const SignInNotice(icon: Icons.inventory_2_outlined, title: 'Track your orders', text: 'Sign in to see where your orders are and to start a return.');
    }
    final mine = ref.watch(ordersProvider);
    final refresh = ref.read(ordersProvider.notifier).refresh;
    return KeepFresh(every: _every, onRefresh: refresh, child: _list(context, mine, refresh));
  }

  Widget _list(BuildContext context, MyOrders mine, Future<void> Function() refresh) {
    if (!mine.isLoaded) {
      final problem = mine.problem;
      return problem == null ? const ListSkeleton() : Center(child: SingleChildScrollView(child: ProblemNotice(problem, onRetry: refresh)));
    }
    if (mine.orders.isEmpty) return const EmptyNotice(icon: Icons.inventory_2_outlined, title: 'No orders yet', text: 'You have no orders yet.');
    final hasColumns = context.hasColumns;
    final open = mine.orders.where((order) => order.id == _open).firstOrNull ?? mine.orders.first;
    final list = NarrowList(
      onRefresh: refresh,
      children: [
        for (final (index, order) in mine.orders.indexed)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Reveal(
              order: index,
              child: _OrderCard(order, mine.purchases, isOpen: hasColumns && order.id == open.id, onOpen: () => hasColumns ? setState(() => _open = order.id) : context.openPage('/orders/${Uri.encodeComponent(order.id)}')),
            ),
          ),
      ],
    );
    return hasColumns ? TwoPanes(startWidth: MediaQuery.sizeOf(context).width < _roomy ? _narrowList : _listWidth, start: list, end: OrderPage(key: ValueKey(open.id), id: open.id)) : list;
  }
}

class _OrderCard extends StatelessWidget {
  const _OrderCard(this.order, this.purchases, {required this.isOpen, required this.onOpen});

  static const int _photos = 3;
  static const double _photoWidth = 52;
  static const double _step = 20;

  final Order order;
  final List<Purchase> purchases;

  /// Whether its details stand beside the list.
  final bool isOpen;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final brand = context.brand;
    final shown = order.lines.take(_photos).toList();
    final more = order.lines.length - 1;
    final unrated = !order.isDelivered ? null : purchases.where((entry) => entry.orderId == order.id && entry.review == null).firstOrNull;
    return InfoCard(
      padding: EdgeInsets.zero,
      isMarked: isOpen,
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  SizedBox(
                    width: _photoWidth + _step * (_photos - 1),
                    height: 68,
                    child: Stack(
                      children: [
                        for (final (index, line) in shown.indexed.toList().reversed)
                          Positioned(
                            left: index * _step,
                            child: Container(
                              width: _photoWidth,
                              height: 68,
                              clipBehavior: Clip.antiAlias,
                              decoration: BoxDecoration(borderRadius: BorderRadius.circular(10), border: Border.all(color: brand.card, width: 2)),
                              child: Photo(line.image),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          order.headline(todayInIndia()),
                          style: context.texts.titleSmall?.copyWith(color: order.isDelivered ? brand.success : (order.isCancelled ? brand.danger : brand.accent)),
                        ),
                        const SizedBox(height: 3),
                        Text('${order.lines.firstOrNull?.name ?? order.id}${more > 0 ? ' and $more more' : ''}', maxLines: 1, overflow: TextOverflow.ellipsis),
                        const SizedBox(height: 3),
                        Text('${formatDay(order.placedAt)} · ${formatMoney(order.total)}', style: context.texts.bodySmall),
                      ],
                    ),
                  ),
                  Icon(Icons.chevron_right_rounded, color: brand.muted),
                ],
              ),
              if (unrated != null) ...[
                const Divider(height: 22),
                Text('Rate ${unrated.name}', maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.bodySmall),
                StarPicker(value: 0, isSmall: true, onChanged: (stars) => unawaited(showReview(context, unrated, stars: stars))),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
