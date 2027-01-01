import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';

import '../../app/navigation.dart';
import '../../app/theme/app_theme.dart';
import '../../app/theme/brand.dart';
import '../../app/window.dart';
import '../../core/config/app_config.dart';
import '../../data/models/coupon.dart';
import '../../data/models/product.dart';
import '../../data/repositories/catalog.dart';
import '../../data/repositories/customer.dart';
import '../../data/repositories/preferences.dart';
import '../../shared/animations/reveal.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/photo.dart';
import '../../shared/widgets/product_card.dart';
import '../../shared/widgets/product_rail.dart';
import '../../shared/widgets/skeletons.dart';
import '../../shared/widgets/states.dart';
import '../../shared/widgets/wish_button.dart';
import '../checkout/checkout_start.dart';
import '../home/shell.dart';
import '../home/shop_frame.dart';
import 'delivery_check.dart';
import 'gallery.dart';
import 'product_details.dart';
import 'product_reviews.dart';
import 'purchase.dart';
import 'quick_add_sheet.dart';
import 'related.dart';
import 'size_advisor/size_help.dart';
import 'size_chooser.dart';

/// Finds the piece behind an id, a web address or a name.
class ProductPage extends ConsumerWidget {
  const ProductPage({super.key, required this.wanted, required this.from});

  final String wanted;

  /// The list it was opened from, so its photo can grow out of the card.
  final String from;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final catalog = ref.watch(catalogProvider);
    final product = catalog.products.where((product) => product.matches(wanted)).firstOrNull;
    if (product != null && product.isListed) return _OpenProduct(product, key: ValueKey(product.id), from: from);
    final Widget body;
    if (catalog.isEmpty) {
      body = catalog.isLoading || catalog.problem == null ? const _Loading() : Center(child: ProblemNotice(catalog.problem!, onRetry: ref.read(catalogProvider.notifier).refresh));
    } else if (product == null && catalog.isLoading) {
      // A new piece may only just have been added.
      body = const _Loading();
    } else {
      body = _Unavailable(hidden: product, rows: suggestionsFor(product, catalog.listed));
    }
    return ShopFrame(current: ShopTab.shop, hasBar: false, appBar: AppBar(), body: body);
  }
}

class _Loading extends StatelessWidget {
  const _Loading();

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Loading',
        child: ListView(
          physics: const NeverScrollableScrollPhysics(),
          children: [
            AspectRatio(aspectRatio: .9, child: Container(color: context.brand.surface2)),
            const Padding(
              padding: EdgeInsets.all(pageMargin),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [SkeletonBox(width: 90), SizedBox(height: 12), SkeletonBox(height: 26), SizedBox(height: 12), SkeletonBox(width: 130, height: 26), SizedBox(height: 20), SkeletonBox(height: 60)],
              ),
            ),
          ],
        ),
      );
}

class _Unavailable extends StatelessWidget {
  const _Unavailable({required this.hidden, required this.rows});

  final Product? hidden;
  final List<Suggestions> rows;

  @override
  Widget build(BuildContext context) => ListView(
        padding: const EdgeInsets.only(bottom: 32),
        children: [
          Notice(
            icon: Icons.checkroom_outlined,
            title: hidden?.name ?? 'This piece has left the shop',
            text: hidden == null
                ? "We don't sell this product any more, or the link has a typing mistake. The rest of the collection is still here for you."
                : 'This piece is not on sale right now. It may come back later, so do check again. Until then, there is plenty more to see.',
            button: 'See all pieces',
            onPressed: () => context.openPage('/browse'),
          ),
          for (final row in rows) _Suggested(row, from: 'instead'),
        ],
      );
}

/// One line of other pieces under the details.
class _Suggested extends StatelessWidget {
  const _Suggested(this.row, {required this.from});

  final Suggestions row;
  final String from;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 26),
        child: ProductRail(title: row.title, products: row.products, from: '$from-${row.title}'),
      );
}

class _OpenProduct extends ConsumerStatefulWidget {
  const _OpenProduct(this.product, {super.key, required this.from});

  final Product product;
  final String from;

  @override
  ConsumerState<_OpenProduct> createState() => _OpenProductState();
}

class _OpenProductState extends ConsumerState<_OpenProduct> {
  static const Duration _addedFor = Duration(seconds: 2);
  static const Duration _pictureWait = Duration(seconds: 8);
  static const double _lying = 840;
  static const double _photoShape = .8;
  static const double _photoShare = .48;

  /// The smallest half of a half-open phone that is worth using on its own.
  static const double _smallestHalf = 200;

  final GlobalKey _sizes = GlobalKey();

  /// The open photo stays open when the phone is folded.
  final GlobalKey _gallery = GlobalKey();
  late SizeChoice _choice = SizeChoice.first(widget.product);
  Coupon? _coupon;
  int _shakes = 0;
  bool _isAdded = false;
  bool _isSharing = false;
  Timer? _addedTimer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) ref.read(interestProvider.notifier).viewed(widget.product.id);
    });
  }

  @override
  void didUpdateWidget(_OpenProduct old) {
    super.didUpdateWidget(old);
    // The stock may have changed while the page was open.
    final product = widget.product;
    if (identical(old.product, product) || _choice.isSeveral) return;
    final size = _choice.size;
    _choice = size == null || product.unitsOf(size) == 0 ? SizeChoice.first(product) : _choice.withSize(size, product);
  }

  @override
  void dispose() {
    _addedTimer?.cancel();
    super.dispose();
  }

  bool _isReady(SizeChoice choice) {
    final problem = choice.problem;
    if (problem == null) return true;
    setState(() => _shakes++);
    Scrollable.ensureVisible(_sizes.currentContext!, duration: Motion.base, alignment: .3);
    showMessage(context, problem, isProblem: true);
    return false;
  }

  void _add(SizeChoice choice) {
    if (!_isReady(choice)) return;
    ref.read(customerProvider.notifier).addToBag(lineOf(widget.product, choice, _coupon));
    setState(() => _isAdded = true);
    _addedTimer?.cancel();
    _addedTimer = Timer(_addedFor, () => setState(() => _isAdded = false));
    showAdded(context, widget.product.name);
  }

  void _buyNow() {
    if (!_isReady(_choice)) return;
    context.push('/checkout', extra: CheckoutStart(lines: [lineOf(widget.product, _choice, _coupon)], isFromBag: false));
  }

  /// The picture carries the shop's name, so it also says so where only the picture is shown. Without it the link alone
  /// is shared, and the other app shows the same picture from the website.
  Future<void> _share() async {
    if (_isSharing) return;
    setState(() => _isSharing = true);
    final product = widget.product;
    final address = '${AppConfig.siteUrl}/product/${product.slug.isEmpty ? product.id : product.slug}';
    final picture = await _sharePicture(product);
    if (!mounted) return;
    setState(() => _isSharing = false);
    await SharePlus.instance.share(ShareParams(
      text: 'Check out ${product.name} on ReeVibes! $address',
      subject: 'ReeVibes: ${product.name}',
      files: picture == null ? null : [XFile(picture.path, mimeType: 'image/jpeg')],
      fileNameOverrides: picture == null ? null : ['ReeVibes-${product.slug.isEmpty ? product.id : product.slug}.jpg'],
    ));
  }

  Future<File?> _sharePicture(Product product) async {
    if (product.image.isEmpty) return null;
    try {
      return await shopPhotos.getSingleFile('${AppConfig.apiUrl}/api/products/${Uri.encodeComponent(product.id)}/share.jpg?shape=tall').timeout(_pictureWait);
    } on Exception catch (error) {
      debugPrint('Sharing without the picture: $error');
      return null;
    }
  }

  @override
  Widget build(BuildContext context) {
    final product = widget.product;
    final catalog = ref.watch(catalogProvider);
    final coupons = catalog.coupons.where((coupon) => coupon.fits(product)).toList();
    final hasColumns = context.hasColumns;
    final part = <Widget>[
      ProductHeading(product: product, rating: catalog.ratingOf(product), coupon: _coupon),
      if (coupons.isNotEmpty) CouponDrawer(coupons: coupons, applied: _coupon, onApply: (coupon) => setState(() => _coupon = coupon)),
      Shake(
        key: _sizes,
        count: _shakes,
        child: SizeChooser(
          product: product,
          choice: _choice,
          price: priceWith(product, _coupon),
          onChanged: (choice) => setState(() => _choice = choice),
          help: SizeHelp(
            product: product,
            onAnswer: (answer) {
              // The size advisor always answers with one size.
              final choice = SizeChoice(size: _choice.size, qty: _choice.isSeveral ? 1 : _choice.qty).withSize(answer.size, product);
              setState(() => _choice = choice);
              if (answer.addsToBag) _add(choice);
            },
          ),
        ),
      ),
      if (Overview.isNeededFor(product)) Overview(product),
      if (product.sections.isNotEmpty) ProductSections(product.sections),
      if (!hasColumns) ...const [DeliveryCheck(), TrustCards()],
      ProductReviews(product),
    ];
    Gallery gallery([double? height]) => Gallery(key: _gallery, photos: product.images, name: product.name, tag: photoTag(widget.from, product.id), overlay: _overlay(product), height: height);
    final details = [
      Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 720),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(pageMargin, 10, pageMargin, 28),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [for (final child in part) Padding(padding: const EdgeInsets.only(bottom: 22), child: child)]),
          ),
        ),
      ),
      for (final row in suggestionsFor(product, catalog.listed)) _Suggested(row, from: 'related-${product.id}'),
    ];
    const below = EdgeInsets.only(bottom: 28);
    final top = MediaQuery.paddingOf(context).top;
    final buy = _BuyBar(isSoldOut: product.isSoldOut, isAdded: _isAdded, onAdd: () => _add(_choice), onBuy: _buyNow);
    return AnnotatedRegion(
      value: overlayFor(Theme.of(context).brightness),
      child: ShopFrame(
        current: ShopTab.shop,
        hasBar: false,
        bottom: hasColumns ? null : buy,
        body: SafeArea(
          bottom: false,
          child: LayoutBuilder(
            builder: (context, box) {
              // A half-open phone stands by itself: the photo on the upper half, everything to tap on the lower one.
              final fold = context.lyingFold;
              final upper = fold == null ? 0.0 : fold.top - top;
              if (fold != null && upper > _smallestHalf && box.maxHeight - upper - fold.height > _smallestHalf) {
                return Column(
                  children: [
                    SizedBox(height: upper, child: gallery(upper)),
                    SizedBox(height: fold.height),
                    Expanded(child: ListView(padding: below, children: details)),
                    if (hasColumns) buy,
                  ],
                );
              }
              // In a wide window the photos stay in view beside the details.
              if (hasColumns) {
                final width = (box.maxHeight * _photoShape).clamp(0.0, box.maxWidth * _photoShare);
                return TwoPanes(
                  startWidth: width,
                  start: LayoutBuilder(
                    builder: (_, pane) => ListView(
                      padding: below,
                      children: [
                        gallery(Gallery.heightFor(pane.maxWidth, product.images.length).clamp(0, box.maxHeight)),
                        const Padding(padding: EdgeInsets.fromLTRB(pageMargin, 18, pageMargin, 0), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [DeliveryCheck(), SizedBox(height: 22), TrustCards()])),
                      ],
                    ),
                  ),
                  end: Column(children: [Expanded(child: ListView(padding: below.copyWith(top: 12), children: details)), buy]),
                );
              }
              // So they do on a phone that lies on its side.
              if (box.maxWidth >= _lying && box.maxWidth > box.maxHeight) {
                return Row(
                  children: [
                    SizedBox(width: (box.maxHeight * _photoShape).clamp(0, box.maxWidth * _photoShare), child: gallery(box.maxHeight)),
                    Expanded(child: ListView(padding: below.copyWith(top: 12), children: details)),
                  ],
                );
              }
              return ListView(padding: below, children: [gallery(), ...details]);
            },
          ),
        ),
      ),
    );
  }

  Widget _overlay(Product product) {
    final glass = context.brand.background.withValues(alpha: .88);
    return Positioned(
      left: 12,
      right: 12,
      top: 12,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          RoundButton(icon: Icons.arrow_back_rounded, label: 'Back', background: glass, onPressed: context.leavePage),
          const Spacer(),
          Column(
            children: [
              WishButton(product),
              const SizedBox(height: 10),
              RoundButton(icon: _isSharing ? Icons.hourglass_top_rounded : Icons.share_outlined, label: 'Share this piece', background: glass, onPressed: _share),
            ],
          ),
        ],
      ),
    );
  }
}

/// Always within reach of the thumb.
class _BuyBar extends StatelessWidget {
  const _BuyBar({required this.isSoldOut, required this.isAdded, required this.onAdd, required this.onBuy});

  final bool isSoldOut;
  final bool isAdded;
  final VoidCallback onAdd;
  final VoidCallback onBuy;

  /// A narrow column of a wide window has room for the words, not for the pictures before them.
  static const double _roomForIcons = 350;

  @override
  Widget build(BuildContext context) {
    final hasIcons = !context.hasColumns || MediaQuery.sizeOf(context).width >= _roomForIcons;
    return DecoratedBox(
      decoration: BoxDecoration(color: context.brand.background, border: Border(top: BorderSide(color: context.brand.border))),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: pageMargin, vertical: 10),
              child: Row(
                children: [
                  Expanded(
                    child: LineButton(
                      label: isSoldOut ? 'Out of stock' : (isAdded ? 'Added to bag' : 'Add to bag'),
                      icon: hasIcons ? Icon(isAdded ? Icons.check_rounded : Icons.shopping_bag_outlined) : null,
                      isWide: true,
                      onPressed: isSoldOut ? null : onAdd,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(child: GoldButton(label: 'Buy now', icon: hasIcons ? const Icon(Icons.bolt_rounded) : null, isWide: true, onPressed: isSoldOut ? null : onBuy)),
                ],
              ),
            ),
            const OfflineBar(),
          ],
        ),
      ),
    );
  }
}
