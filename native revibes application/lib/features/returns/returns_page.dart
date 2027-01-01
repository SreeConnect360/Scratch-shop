import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/brand.dart';
import '../../core/errors/app_problem.dart';
import '../../core/utils/format.dart';
import '../../data/models/order.dart';
import '../../data/repositories/orders.dart';
import '../../data/repositories/providers.dart';
import '../../data/repositories/session.dart';
import '../home/shell.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/page_frame.dart';
import '../../shared/widgets/photo_picker.dart';
import '../../shared/widgets/skeletons.dart';
import '../../shared/widgets/states.dart';
import '../orders/keep_fresh.dart';
import '../orders/timeline_view.dart';
import '../products/photo_viewer.dart';

class ReturnsPage extends ConsumerStatefulWidget {
  const ReturnsPage({super.key});

  @override
  ConsumerState<ReturnsPage> createState() => _ReturnsPageState();
}

class _ReturnsPageState extends ConsumerState<ReturnsPage> {
  static const Duration _every = Duration(seconds: 150);

  /// The list first, then the courier's news for returns that are still going on.
  Future<void> _refresh() async {
    final orders = ref.read(ordersProvider.notifier);
    await orders.refresh();
    if (!mounted) return;
    final open = ref.read(ordersProvider).returns.where((entry) => entry.isOpen).toList();
    await Future.wait([for (final entry in open) _askCourier(orders, entry.id)]);
  }

  static Future<void> _askCourier(OrdersNotifier orders, String id) async {
    try {
      await orders.refreshReturn(id);
    } on AppProblem catch (problem) {
      debugPrint('A return will be refreshed later: ${problem.message}');
    }
  }

  @override
  Widget build(BuildContext context) => PageFrame(title: 'My returns', tab: ShopTab.account, child: _body(context));

  Widget _body(BuildContext context) {
    if (ref.watch(sessionProvider) == null) {
      return const SignInNotice(icon: Icons.assignment_return_outlined, title: 'Your returns', text: 'Sign in to see where your orders are and to start a return.');
    }
    return KeepFresh(every: _every, onRefresh: _refresh, child: _list(ref.watch(ordersProvider)));
  }

  Widget _list(MyOrders mine) {
    if (!mine.isLoaded) {
      final problem = mine.problem;
      return problem == null ? const ListSkeleton() : Center(child: SingleChildScrollView(child: ProblemNotice(problem, onRetry: _refresh)));
    }
    return NarrowList(
      onRefresh: _refresh,
      children: [
        if (mine.returns.isEmpty)
          const Notice(icon: Icons.assignment_return_outlined, title: 'No returns', text: 'You have no returns. Open a delivered order to send something back within 7 days.')
        else
          for (final entry in mine.returns) Padding(padding: const EdgeInsets.only(bottom: 14), child: _ReturnCard(entry)),
      ],
    );
  }
}

class _ReturnCard extends ConsumerWidget {
  const _ReturnCard(this.entry);

  final ReturnRequest entry;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final brand = context.brand;
    final next = entry.whatHappensNext;
    final size = entry.selectedSize == null ? '' : 'size ${entry.selectedSize}, ';
    return InfoCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(entry.productName, style: context.texts.titleMedium),
          const SizedBox(height: 2),
          Text('${size}quantity ${entry.qty}. Asked ${formatDay(entry.requestedAt)}.', style: context.texts.bodySmall),
          if (entry.reason.isNotEmpty) Text(entry.reason, style: context.texts.bodySmall),
          const SizedBox(height: 16),
          if (entry.isRejected)
            Text('This return was not accepted. ${entry.rejectionReason ?? ''}'.trim(), style: context.texts.bodyMedium?.copyWith(color: brand.danger))
          else
            TimelineView(Timeline.ofReturn(entry.status)),
          if (next != null) Padding(padding: const EdgeInsets.only(top: 14), child: Text(next, style: context.texts.bodyMedium)),
          if (entry.isRefunded)
            Padding(
              padding: const EdgeInsets.only(top: 14),
              child: SelectableText(
                '${formatMoney(entry.refundAmount)} was sent on ${formatDay(entry.refundDate)}.${entry.refundReference == null ? '' : ' Reference: ${entry.refundReference}'}',
                style: context.texts.bodyMedium?.copyWith(color: brand.success),
              ),
            ),
          if (entry.events.length > 1) ...[const Divider(height: 26), TrackingList(entry.events)],
          if (entry.photos.isNotEmpty) ...[
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              children: [
                for (final (index, photo) in entry.photos.indexed)
                  ClipRRect(
                    borderRadius: BorderRadius.circular(8),
                    child: SizedBox(
                      width: 56,
                      height: 56,
                      child: CustomerPhoto(photo, label: 'Photo ${index + 1}', onTap: () => openPhotos(context, entry.photos, start: index, name: entry.productName, headers: ref.read(apiProvider).photoHeaders(photo))),
                    ),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
