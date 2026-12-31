import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../data/models/collection.dart';
import '../../data/models/product.dart';
import '../../data/repositories/catalog.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/photo.dart';
import '../../shared/widgets/product_card.dart';
import '../../shared/widgets/skeletons.dart';
import '../../shared/widgets/states.dart';
import '../home/bottom_bar.dart';
import '../home/shell.dart';
import '../products/quick_add_sheet.dart';

/// Every collection as a clothes rail to swipe along, in the admin's order.
class CollectionsPage extends ConsumerWidget {
  const CollectionsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final catalog = ref.watch(catalogProvider);
    final refresh = ref.read(catalogProvider.notifier).refresh;
    final open = catalog.openCollections;
    final Widget body;
    if (catalog.isEmpty) {
      body = catalog.problem != null && !catalog.isLoading ? Center(child: ProblemNotice(catalog.problem!, onRetry: refresh)) : const ListSkeleton(height: 320);
    } else if (open.isEmpty) {
      body = Notice(icon: Icons.checkroom_outlined, title: 'No collections right now', text: 'We are putting the next one together.', button: 'See all pieces', onPressed: () => context.openPage('/browse'));
    } else {
      body = RefreshIndicator(
        onRefresh: refresh,
        child: ListView.builder(
          padding: const EdgeInsets.only(bottom: 24),
          itemCount: open.length,
          itemBuilder: (_, index) => ClothesRail(collection: open[index], products: pickProducts(catalog.listed, open[index].productIds), page: '/browse?bucketId=${Uri.encodeQueryComponent(open[index].slugAmong(catalog.collections))}'),
        ),
      );
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Collections')),
      body: Column(children: [Expanded(child: body), const OfflineBar()]),
      bottomNavigationBar: const ShopBottomBar(current: ShopTab.shop),
    );
  }
}

/// One collection: its name, and its pieces on a rail that turns while it is swiped.
class ClothesRail extends StatefulWidget {
  const ClothesRail({super.key, required this.collection, required this.products, required this.page});

  final Collection collection;
  final List<Product> products;
  final String page;

  @override
  State<ClothesRail> createState() => _ClothesRailState();
}

class _ClothesRailState extends State<ClothesRail> {
  static const double _widest = .5;
  static const double _shape = 1.36;
  static const double _hanger = 34;

  /// How much of the screen's height one piece may take, so that it stays whole on a wide screen.
  static const double _tallest = .52;

  double _share = _widest;
  late PageController _swing = PageController(viewportFraction: _share, initialPage: widget.products.length > 2 ? 1 : 0);
  late int _middle = _swing.initialPage;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final screen = MediaQuery.sizeOf(context);
    final share = ((screen.height * _tallest - _hanger) / _shape / screen.width).clamp(.12, _widest);
    if (share == _share) return;
    final place = _middle;
    final old = _swing;
    WidgetsBinding.instance.addPostFrameCallback((_) => old.dispose());
    _share = share;
    _swing = PageController(viewportFraction: share, initialPage: place);
  }

  @override
  void dispose() {
    _swing.dispose();
    super.dispose();
  }

  double _distance(int index) => _swing.hasClients && _swing.position.haveDimensions ? index - (_swing.page ?? _middle.toDouble()) : (index - _middle).toDouble();

  @override
  Widget build(BuildContext context) {
    final product = widget.products[_middle.clamp(0, widget.products.length - 1)];
    final width = MediaQuery.sizeOf(context).width * _share;
    return Padding(
      padding: const EdgeInsets.only(top: 14, bottom: 18),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(pageMargin, 0, 8, 0),
            child: Row(
              children: [
                Expanded(child: Semantics(header: true, child: Text(widget.collection.name, style: context.texts.titleLarge))),
                TextLink(label: 'View all', color: context.brand.muted, onPressed: () => context.openPage(widget.page)),
              ],
            ),
          ),
          SizedBox(
            height: width * _shape + _hanger,
            child: Stack(
              children: [
                const Positioned(left: 0, right: 0, top: 9, child: _Rod()),
                PageView.builder(
                  controller: _swing,
                  itemCount: widget.products.length,
                  onPageChanged: (index) {
                    HapticFeedback.selectionClick();
                    setState(() => _middle = index);
                  },
                  itemBuilder: (_, index) => AnimatedBuilder(
                    animation: _swing,
                    builder: (_, child) => _hang(_distance(index).clamp(-2.0, 2.0), child!),
                    // Its own layer: turning it does not draw it again.
                    child: RepaintBoundary(
                      child: _Garment(
                        product: widget.products[index],
                        from: 'rail-${widget.collection.id}',
                        onTap: () => index == _middle
                            ? context.openProduct(widget.products[index], from: 'rail-${widget.collection.id}')
                            : _swing.animateToPage(index, duration: Motion.slow, curve: Motion.enter),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          AnimatedSwitcher(
            duration: Motion.base,
            child: Padding(
              key: ValueKey(product.id),
              padding: const EdgeInsets.fromLTRB(pageMargin, 12, pageMargin, 0),
              child: Column(
                children: [
                  Text(product.name, textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.titleMedium),
                  const SizedBox(height: 2),
                  Text(product.pricing.text, style: context.texts.titleSmall?.copyWith(color: context.brand.accent)),
                  const SizedBox(height: 10),
                  LineButton(label: product.isSoldOut ? 'Sold out' : 'Add to bag', isCompact: true, onPressed: product.isSoldOut ? null : () => showQuickAdd(context, product)),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// The one in the middle faces the shopper; the others turn away on their hanger.
  Widget _hang(double distance, Widget child) {
    if (context.isStill) return child;
    return Opacity(
      opacity: (1 - distance.abs() * .28).clamp(0, 1),
      child: Transform(
        alignment: Alignment.topCenter,
        transform: Matrix4.identity()
          ..setEntry(3, 2, .0014)
          ..rotateY(-distance * .62)
          ..rotateZ(sin(distance * pi) * .025)
          ..scaleByDouble(1 - distance.abs() * .1, 1 - distance.abs() * .1, 1, 1),
        child: child,
      ),
    );
  }
}

class _Rod extends StatelessWidget {
  const _Rod();

  @override
  Widget build(BuildContext context) => Container(
        height: 6,
        decoration: const BoxDecoration(
          gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Gold.soft, Gold.base, Gold.deep]),
          boxShadow: [BoxShadow(color: Color(0x33000000), blurRadius: 6, offset: Offset(0, 4))],
        ),
      );
}

class _Garment extends StatelessWidget {
  const _Garment({required this.product, required this.from, required this.onTap});

  final Product product;
  final String from;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: '${product.name}, ${product.pricing.text}',
        excludeSemantics: true,
        child: GestureDetector(
          onTap: onTap,
          child: Column(
            children: [
              CustomPaint(size: const Size(74, 34), painter: _HangerPainter(context.brand.ink.withValues(alpha: .55))),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  child: Hero(tag: photoTag(from, product.id), child: ClipRRect(borderRadius: BorderRadius.circular(16), child: Photo(product.image))),
                ),
              ),
            ],
          ),
        ),
      );
}

class _HangerPainter extends CustomPainter {
  const _HangerPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final wire = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final middle = size.width / 2;
    canvas
      ..drawArc(Rect.fromCircle(center: Offset(middle, 12), radius: 6), pi, pi * 1.5, false, wire)
      ..drawPath(
        Path()
          ..moveTo(middle, 18)
          ..lineTo(middle, 21)
          ..moveTo(2, size.height)
          ..quadraticBezierTo(middle * .5, 24, middle, 21)
          ..quadraticBezierTo(middle * 1.5, 24, size.width - 2, size.height),
        wire,
      );
  }

  @override
  bool shouldRepaint(_HangerPainter old) => old.color != color;
}
