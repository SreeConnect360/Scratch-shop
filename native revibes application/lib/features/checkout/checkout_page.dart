import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../app/window.dart';
import '../../core/errors/app_problem.dart';
import '../../core/utils/format.dart';
import '../../data/models/order.dart';
import '../../data/models/product.dart';
import '../../data/repositories/catalog.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/orders.dart';
import '../../data/repositories/services.dart';
import '../../data/repositories/session.dart';
import '../../data/rules/bag_rules.dart';
import '../../shared/animations/reveal.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/page_frame.dart';
import '../../shared/widgets/photo.dart';
import '../../shared/widgets/states.dart';
import '../info/help_pages.dart';
import 'address_step.dart';
import 'checkout_start.dart';
import 'money_lines.dart';
import 'order_placed_page.dart';
import 'pay_choice.dart';
import 'steps_bar.dart';

export 'checkout_start.dart';

/// Address, then payment. An order exists only once the server has checked the payment and says so.
class CheckoutPage extends ConsumerStatefulWidget {
  const CheckoutPage({super.key, required this.start});

  final CheckoutStart start;

  @override
  ConsumerState<CheckoutPage> createState() => _CheckoutPageState();
}

class _CheckoutPageState extends ConsumerState<CheckoutPage> {
  bool _isPaying = false;
  int _address = 0;
  PayWay _way = PayWay.online;
  bool _isBusy = false;
  int _shakes = 0;
  String? _problem;

  late final BagTotals _totals = BagTotals.of(widget.start.lines, widget.start.coupon, ref.read(catalogProvider).products);

  @override
  void initState() {
    super.initState();
    // The wallet may have changed on the website since.
    unawaited(ref.read(customerProvider.notifier).refresh());
  }

  /// Cash is offered only when the store allows it for every piece in the order.
  bool _allowsCash(List<Product> products) =>
      widget.start.lines.every((line) => products.any((product) => product.id == line.productId && product.allowsCash));

  void _refuse(String problem) {
    if (!mounted) return;
    HapticFeedback.heavyImpact();
    setState(() {
      _problem = problem;
      _shakes++;
    });
  }

  void _toPayment() {
    final addresses = ref.read(customerProvider).addresses;
    final problem = _address < addresses.length ? addresses[_address].problem : 'Add an address first.';
    if (problem != null) return _refuse(problem);
    setState(() {
      _isPaying = true;
      _problem = null;
    });
  }

  Future<void> _pay() async {
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    try {
      await _order();
    } on PaidButNotRecorded catch (paid) {
      if (mounted) await _explainPaid(paid.paymentId);
    } on AppProblem catch (problem) {
      _refuse(problem.message);
      unawaited(ref.read(customerProvider.notifier).refresh());
    } finally {
      if (mounted) setState(() => _isBusy = false);
    }
  }

  Future<void> _order() async {
    final account = ref.read(customerProvider);
    if (_address >= account.addresses.length) throw const AppProblem('Choose an address first.');
    // Someone may have bought the last one, or its price may have changed, since the bag was opened.
    final products = await ref.read(catalogProvider.notifier).loadProducts();
    final changed = findCheckoutProblem(widget.start.lines, products, ref.read(catalogProvider).coupons);
    if (changed != null) throw AppProblem(changed);

    if (_way == PayWay.wallet && account.wallet < _totals.total) throw AppProblem('Add ${formatMoney(_totals.total - account.wallet)} to your wallet first, or choose Pay online.');
    if (_way == PayWay.cash && !_allowsCash(products)) throw const AppProblem('This order cannot be paid in cash any more. Choose another way to pay.');

    final payment = switch (_way) { PayWay.online => OrderPayment.online, PayWay.wallet => OrderPayment.wallet, PayWay.cash => OrderPayment.cash };
    final draft = OrderDraft(lines: widget.start.lines, address: account.addresses[_address], total: _totals.total, payment: payment, coupon: widget.start.coupon);
    final desk = ref.read(orderDeskProvider);
    PaymentProof? proof;
    if (draft.toPay > 0) {
      proof = await ref.read(paymentProvider).collect(
            order: await desk.startPayment(draft),
            description: 'Order from ReeVibes',
            name: account.profile.fullName,
            email: account.profile.email,
            phone: account.profile.phone.isNotEmpty ? account.profile.phone : account.addresses[_address].phone,
          );
      if (proof == null) throw const AppProblem('The payment was cancelled.');
    }
    _finish(await desk.place(draft, proof), draft);
  }

  void _finish(Order order, OrderDraft draft) {
    final customer = ref.read(customerProvider.notifier);
    if (widget.start.isFromBag) customer.removeFromBag([for (final line in widget.start.lines) line.key]);
    if (draft.fromWallet > 0) customer.showWallet(ref.read(customerProvider).wallet - draft.fromWallet);
    unawaited(customer.refresh());
    unawaited(ref.read(ordersProvider.notifier).refresh());
    unawaited(ref.read(catalogProvider.notifier).refresh());
    if (!mounted) return;
    context.go('/order-placed', extra: PlacedOrder(id: order.id));
  }

  /// Money left the account and the server could not be told. The app keeps trying; the customer must know.
  Future<void> _explainPaid(String paymentId) {
    final email = ref.read(catalogProvider).contact.email;
    return showDialog<void>(
      context: context,
      anchorPoint: handSide,
      barrierDismissible: false,
      builder: (dialog) => AlertDialog(
        title: const Text("Please don't pay again"),
        content: SelectableText('Your payment went through but the order was not recorded. The app tries again by itself. If the order is not under My orders soon, email $email with payment ID $paymentId.'),
        actions: [
          TextButton(
            onPressed: () {
              unawaited(Clipboard.setData(ClipboardData(text: paymentId)));
              showMessage(null, 'Payment ID copied.');
            },
            child: const Text('Copy payment ID'),
          ),
          TextButton(onPressed: () => contact(dialog, 'mailto:$email?subject=${Uri.encodeComponent('Payment $paymentId')}'), child: const Text('Email us')),
          TextButton(
            onPressed: () {
              Navigator.pop(dialog);
              context.go('/');
              context.openPage('/orders');
            },
            child: const Text('My orders'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (ref.watch(sessionProvider) == null) {
      return const PageFrame(title: 'Checkout', hasRail: false, child: SignInNotice(icon: Icons.lock_outline_rounded, title: 'Sign in to order', text: 'Your bag stays as it is. After signing in you can go on right here.'));
    }
    final balance = ref.watch(customerProvider.select((account) => account.wallet));
    final allowsCash = _allowsCash(ref.watch(catalogProvider.select((catalog) => catalog.products)));
    final way = _way == PayWay.cash && !allowsCash ? PayWay.online : _way;
    final steps = [
      StepsBar(_isPaying ? 2 : 1),
      const SizedBox(height: 12),
      AnimatedSwitcher(
        duration: context.isStill ? Duration.zero : Motion.base,
        child: _isPaying ? _payment(context, way, balance, allowsCash) : _delivery(context),
      ),
    ];
    final summary = _Summary(start: widget.start, totals: _totals);
    return PopScope(
      canPop: !_isPaying && !_isBusy,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !_isBusy) setState(() => _isPaying = false);
      },
      child: PageFrame(
        title: 'Checkout',
        hasRail: false,
        bottom: context.hasColumns ? null : _buttonBar(context, way, balance),
        child: AbsorbPointer(
          absorbing: _isBusy,
          child: context.hasColumns
              ? TwoPanes(
                  start: NarrowList(children: steps),
                  end: Column(children: [Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(0, 12, pageMargin, 16), children: [FormProblem(_problem), summary])), _buttonBar(context, way, balance)]),
                )
              : NarrowList(children: [...steps, const SizedBox(height: 14), FormProblem(_problem), summary]),
        ),
      ),
    );
  }

  Widget _delivery(BuildContext context) => Column(
        key: const ValueKey('address'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Deliver to', style: context.texts.titleLarge),
          const SizedBox(height: 12),
          AddressStep(chosen: _address, onChosen: (index) => setState(() => _address = index)),
        ],
      );

  Widget _payment(BuildContext context, PayWay way, double balance, bool allowsCash) => Column(
        key: const ValueKey('payment'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('How do you want to pay?', style: context.texts.titleLarge),
          const SizedBox(height: 12),
          PayChoice(chosen: way, total: _totals.total, balance: balance, allowsCash: allowsCash, onChosen: (way) => setState(() => _way = way)),
        ],
      );

  String _buttonText(PayWay way) {
    if (!_isPaying) return 'Continue to payment';
    if (_isBusy) return 'Placing your order…';
    return switch (way) {
      PayWay.online => 'Pay ${formatMoney(_totals.total)}',
      PayWay.wallet => 'Pay ${formatMoney(_totals.total)} from wallet',
      PayWay.cash => 'Place order',
    };
  }

  Widget _buttonBar(BuildContext context, PayWay way, double balance) => DecoratedBox(
        decoration: BoxDecoration(color: context.brand.background, border: Border(top: BorderSide(color: context.brand.border))),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(pageMargin, 10, pageMargin, 10),
            child: Shake(
              count: _shakes,
              child: GoldButton(
                label: _buttonText(way),
                icon: Icon(_isPaying ? Icons.lock_outline_rounded : Icons.arrow_forward_rounded),
                isBusy: _isBusy,
                isWide: true,
                onPressed: !_isPaying ? _toPayment : (way == PayWay.wallet && balance < _totals.total ? null : _pay),
              ),
            ),
          ),
        ),
      );
}

class _Summary extends StatelessWidget {
  const _Summary({required this.start, required this.totals});

  final CheckoutStart start;
  final BagTotals totals;

  @override
  Widget build(BuildContext context) => InfoCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Your order', style: context.texts.titleMedium),
            const SizedBox(height: 12),
            for (final line in start.lines)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(
                  children: [
                    ClipRRect(borderRadius: BorderRadius.circular(8), child: SizedBox(width: 42, height: 54, child: Photo(line.image))),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(line.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.bodyMedium),
                          Text('Size ${sizesOf(line)}, quantity ${line.qty}', style: context.texts.bodySmall),
                        ],
                      ),
                    ),
                    Text(formatMoney(line.total), style: context.texts.bodyMedium),
                  ],
                ),
              ),
            const Divider(height: 16),
            if (totals.discount > 0) ...[
              MoneyLine('Subtotal', formatMoney(totals.subtotal)),
              MoneyLine('Coupon ${start.coupon?.code ?? ''}', '−${formatMoney(totals.discount)}', isGood: true),
            ],
            if (totals.cashback > 0) MoneyLine('Back to your wallet after delivery', formatMoney(totals.cashback), isGood: true),
            const MoneyLine('Shipping', 'FREE', isGood: true),
            MoneyLine('Total', formatMoney(totals.total), isTotal: true),
          ],
        ),
      );
}
