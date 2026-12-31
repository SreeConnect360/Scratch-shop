import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../core/errors/app_problem.dart';
import '../../core/services/phone.dart';
import '../../core/utils/format.dart';
import '../../data/models/bag_line.dart';
import '../../data/models/order.dart';
import '../../data/repositories/orders.dart';
import '../../data/repositories/services.dart';
import '../../data/repositories/session.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/page_frame.dart';
import '../../shared/widgets/photo.dart';
import '../../shared/widgets/skeletons.dart';
import '../../shared/widgets/states.dart';
import '../checkout/money_lines.dart';
import '../returns/return_sheet.dart';
import '../reviews/review_sheet.dart';
import 'cancel_sheet.dart';
import 'keep_fresh.dart';
import 'timeline_view.dart';

class OrderPage extends ConsumerStatefulWidget {
  const OrderPage({super.key, required this.id});

  final String id;

  @override
  ConsumerState<OrderPage> createState() => _OrderPageState();
}

class _OrderPageState extends ConsumerState<OrderPage> {
  static const Duration _askCourierEvery = Duration(seconds: 150);

  bool _isOpening = false;

  /// Loads the list when the order is not on this phone yet, then asks the courier while it is on its way.
  Future<void> _refresh() async {
    final orders = ref.read(ordersProvider.notifier);
    if (ref.read(ordersProvider).orderOf(widget.id) == null) await orders.refresh();
    if (!mounted || !(ref.read(ordersProvider).orderOf(widget.id)?.isOnItsWay ?? false)) return;
    try {
      await orders.refreshOrder(widget.id);
    } on AppProblem catch (problem) {
      debugPrint('The courier will be asked later: ${problem.message}');
    }
  }

  Future<void> _openInvoice(Order order) async {
    setState(() => _isOpening = true);
    try {
      final html = await ref.read(ordersProvider.notifier).invoice(order.id);
      await ref.read(documentsProvider).print(html, name: 'ReeVibes invoice ${order.id}');
    } on AppProblem catch (problem) {
      showMessage(null, problem.message, isProblem: true);
    } finally {
      if (mounted) setState(() => _isOpening = false);
    }
  }

  @override
  Widget build(BuildContext context) => PageFrame(title: 'Order', child: _body(context));

  Widget _body(BuildContext context) {
    if (ref.watch(sessionProvider) == null) {
      return const SignInNotice(icon: Icons.inventory_2_outlined, title: 'Track your orders', text: 'Sign in to see where your orders are and to start a return.');
    }
    final mine = ref.watch(ordersProvider);
    return KeepFresh(every: _askCourierEvery, onRefresh: _refresh, child: _content(context, mine));
  }

  Widget _content(BuildContext context, MyOrders mine) {
    final order = mine.orderOf(widget.id);
    if (order != null) return _details(context, order, mine);
    if (mine.isLoading) return const ListSkeleton();
    if (mine.problem != null) return Center(child: SingleChildScrollView(child: ProblemNotice(mine.problem!, onRetry: _refresh)));
    if (!mine.isLoaded) return const ListSkeleton();
    return Center(
      child: SingleChildScrollView(
        child: Notice(icon: Icons.search_off_rounded, title: 'Order not found', text: 'This order is not in your account.', button: 'My orders', onPressed: () => context.openPage('/orders')),
      ),
    );
  }

  Widget _details(BuildContext context, Order order, MyOrders mine) {
    final daysLeft = order.returnDaysLeft(DateTime.now());
    return NarrowList(
      onRefresh: () async {
        await ref.read(ordersProvider.notifier).refresh();
        await _refresh();
      },
      children: [
        Semantics(header: true, child: Text(order.headline(todayInIndia()), style: context.texts.headlineSmall)),
        const SizedBox(height: 4),
        Text('Order ${order.id}, placed ${formatDay(order.placedAt)}', style: context.texts.bodySmall),
        if (order.cancelReason != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('Reason: ${order.cancelReason}', style: context.texts.bodySmall)),
        const SizedBox(height: 18),
        // The refund's own steps say that the order was cancelled.
        if (order.refund == null) ...[TimelineView(Timeline.ofOrder(order.status)), const SizedBox(height: 18)],
        if (order.refund != null) _Refund(order.refund!),
        if (order.lastPlace != null) _LastSeen(order),
        if (order.trackingNumber != null) _Courier(order),
        if (order.events.isNotEmpty) ...[InfoCard(child: TrackingList(order.events)), const SizedBox(height: 14)],
        InfoCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final (index, line) in order.lines.indexed) ...[if (index > 0) const Divider(height: 24), _OrderLine(order: order, line: line, mine: mine, canReturn: daysLeft > 0)],
              if (order.isDelivered)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(daysLeft > 0 ? 'You can return pieces for ${countOf(daysLeft, 'more day', 'more days')}.' : 'The ${Order.returnDays} days for returns are over.', style: context.texts.bodySmall),
                ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        _DeliverTo(order.deliverTo),
        _Payment(order),
        const SizedBox(height: 18),
        Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            LineButton(label: 'Invoice', icon: const Icon(Icons.receipt_long_outlined), isBusy: _isOpening, onPressed: () => _openInvoice(order)),
            LineButton(label: 'Get help', icon: const Icon(Icons.help_outline_rounded), onPressed: () => context.openPage('/contact')),
            if (order.canCancel) LineButton(label: 'Cancel order', icon: Icon(Icons.close_rounded, color: context.brand.danger), onPressed: () => showCancel(context, order)),
          ],
        ),
      ],
    );
  }
}

/// Where the money of a cancelled order is.
class _Refund extends StatelessWidget {
  const _Refund(this.refund);

  final OrderRefund refund;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: InfoCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(child: Text(refund.isDone ? 'Refunded' : 'Your refund', style: context.texts.titleMedium)),
                  Text(formatMoney(refund.amount), style: context.texts.titleMedium?.copyWith(color: refund.isDone ? context.brand.success : context.brand.accent)),
                ],
              ),
              const SizedBox(height: 14),
              TimelineView(refund.timeline),
              const SizedBox(height: 14),
              Text(refund.text),
              if (refund.reference != null) Padding(padding: const EdgeInsets.only(top: 8), child: SelectableText('Reference: ${refund.reference}', style: context.texts.bodySmall)),
            ],
          ),
        ),
      );
}

class _LastSeen extends StatelessWidget {
  const _LastSeen(this.order);

  final Order order;

  @override
  Widget build(BuildContext context) {
    final goal = [order.deliverTo['city'] ?? '', order.deliverTo['pincode'] ?? ''].where((part) => part.isNotEmpty).join(' ');
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.location_on_outlined, size: 20, color: context.brand.accent),
          const SizedBox(width: 8),
          Expanded(
            child: Text.rich(TextSpan(
              text: 'Last seen in ',
              children: [TextSpan(text: order.lastPlace, style: const TextStyle(fontWeight: FontWeight.w700)), if (goal.isNotEmpty) TextSpan(text: ', on its way to $goal')],
            )),
          ),
        ],
      ),
    );
  }
}

class _Courier extends StatelessWidget {
  const _Courier(this.order);

  final Order order;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: InfoCard(
          padding: const EdgeInsets.fromLTRB(16, 8, 6, 8),
          child: Row(
            children: [
              Icon(Icons.local_shipping_outlined, color: context.brand.accent),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(order.courierPartner ?? 'Courier', style: context.texts.bodySmall),
                    Text(order.trackingNumber!, style: context.texts.titleSmall),
                    if (order.trackingUrl != null) TextLink(label: 'Track with the courier', icon: Icons.open_in_new_rounded, onPressed: () => openOutside(order.trackingUrl!)),
                  ],
                ),
              ),
              RoundButton(
                icon: Icons.copy_rounded,
                label: 'Copy tracking number',
                iconSize: 18,
                onPressed: () {
                  unawaited(Clipboard.setData(ClipboardData(text: order.trackingNumber!)));
                  showMessage(context, 'Tracking number copied.');
                },
              ),
            ],
          ),
        ),
      );
}

class _OrderLine extends StatelessWidget {
  const _OrderLine({required this.order, required this.line, required this.mine, required this.canReturn});

  final Order order;
  final BagLine line;
  final MyOrders mine;
  final bool canReturn;

  @override
  Widget build(BuildContext context) {
    final purchase = order.isDelivered ? mine.purchaseOf(line.productId) : null;
    final asked = mine.returns.where((entry) => entry.orderId == order.id && entry.productId == line.productId && (entry.selectedSize == null || entry.selectedSize == line.selectedSize)).firstOrNull;
    final units = order.returnableUnits(line, mine.returns);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        GestureDetector(
          onTap: () => context.openPage('/product/${Uri.encodeComponent(line.productId)}'),
          child: ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 64, height: 82, child: Photo(line.image, label: line.name))),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(line.name, style: context.texts.titleSmall),
              const SizedBox(height: 2),
              Text('Size ${sizesOf(line)}, quantity ${line.qty}', style: context.texts.bodySmall),
              const SizedBox(height: 2),
              Text(formatMoney(line.total), style: context.texts.bodyMedium),
              Wrap(
                spacing: 4,
                children: [
                  if (purchase != null) TextLink(label: purchase.review == null ? 'Rate and review' : 'You gave ${purchase.review!.rating} of 5', onPressed: () => showReview(context, purchase)),
                  if (canReturn && units > 0) TextLink(label: 'Return', onPressed: () => showReturn(context, order: order, line: line, units: units)),
                  if (asked != null) TextLink(label: 'Return: ${asked.status}', color: context.brand.muted, onPressed: () => context.openPage('/my-returns')),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _DeliverTo extends StatelessWidget {
  const _DeliverTo(this.address);

  final Map<String, String> address;

  @override
  Widget build(BuildContext context) {
    String of(String key) => address[key] ?? '';
    final lines = [of('street'), of('city'), [of('state'), of('pincode')].where((part) => part.isNotEmpty).join(' '), of('phone')].where((line) => line.isNotEmpty).toList();
    if (lines.isEmpty && of('name').isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: InfoCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Delivery address', style: context.texts.bodySmall),
            const SizedBox(height: 4),
            if (of('name').isNotEmpty) Text(of('name'), style: context.texts.titleSmall),
            for (final line in lines) Text(line, style: context.texts.bodyMedium?.copyWith(color: context.brand.muted)),
          ],
        ),
      ),
    );
  }
}

class _Payment extends StatelessWidget {
  const _Payment(this.order);

  final Order order;

  @override
  Widget build(BuildContext context) {
    final discount = order.listed - order.total;
    return InfoCard(
      child: Column(
        children: [
          MoneyLine('Items', formatMoney(order.listed)),
          if (discount > 0) MoneyLine('Discount', '−${formatMoney(discount)}', isGood: true),
          const MoneyLine('Delivery', 'Free', isGood: true),
          if (order.walletAmountUsed > 0) MoneyLine('From wallet', formatMoney(order.walletAmountUsed)),
          if (order.razorpayAmountPaid > 0) MoneyLine('Paid online', formatMoney(order.razorpayAmountPaid)),
          if (order.paymentDetail ?? order.paymentMethod case final how?) MoneyLine('Paid with', how),
          if (order.paymentStatus != null && order.paymentStatus != 'Paid' && order.refund == null) MoneyLine('Status', order.paymentStatus!),
          const Divider(height: 18),
          MoneyLine('Total', formatMoney(order.total), isTotal: true),
        ],
      ),
    );
  }
}
