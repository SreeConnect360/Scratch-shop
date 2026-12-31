import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/app_problem.dart';
import '../../core/utils/json.dart';
import '../models/collection.dart';
import '../models/coupon.dart';
import '../models/product.dart';
import '../models/review.dart';
import '../models/store_contact.dart';
import '../rules/homepage.dart';
import 'preferences.dart';
import 'providers.dart';

/// The shop as every visitor sees it.
class Catalog {
  Catalog({this.products = const [], this.collections = const [], this.layout = const {}, this.coupons = const [], this.reviews = const [], this.sold = const {}, this.contact = const StoreContact(), this.isLoading = false, this.problem});

  /// Also hidden pieces, so a bag can say why one of them can't be bought.
  final List<Product> products;
  final List<Collection> collections;
  final Json layout;
  final List<Coupon> coupons;
  final List<Review> reviews;
  final Map<String, int> sold;
  final StoreContact contact;
  final bool isLoading;

  /// Why the last refresh failed; what was loaded before stays.
  final AppProblem? problem;

  bool get isEmpty => products.isEmpty;

  /// What can be bought, newest first.
  late final List<Product> listed = products.where((product) => product.isListed).toList();
  late final Map<String, List<Review>> reviewsByProduct = () {
    final found = <String, List<Review>>{};
    for (final review in reviews) {
      if (review.isApproved) (found[review.productId] ??= []).add(review);
    }
    return found;
  }();
  late final List<Collection> openCollections = collections.where((entry) => !entry.isHidden && pickProducts(listed, entry.productIds).isNotEmpty).toList();

  ProductRating? ratingOf(Product product) => rateProduct(product, reviewsByProduct[product.id] ?? const []);

  Catalog copyWith({
    List<Product>? products,
    List<Collection>? collections,
    Json? layout,
    List<Coupon>? coupons,
    List<Review>? reviews,
    Map<String, int>? sold,
    StoreContact? contact,
    bool? isLoading,
    AppProblem? Function()? problem,
  }) =>
      Catalog(
        products: products ?? this.products,
        collections: collections ?? this.collections,
        layout: layout ?? this.layout,
        coupons: coupons ?? this.coupons,
        reviews: reviews ?? this.reviews,
        sold: sold ?? this.sold,
        contact: contact ?? this.contact,
        isLoading: isLoading ?? this.isLoading,
        problem: problem == null ? this.problem : problem(),
      );
}

final NotifierProvider<CatalogNotifier, Catalog> catalogProvider = NotifierProvider(CatalogNotifier.new);

/// Whether the shop can be reached. A phone can be on Wi-Fi that leads nowhere.
final Provider<bool> reachableProvider =
    Provider((ref) => ref.watch(onlineProvider) && !ref.watch(catalogProvider.select((catalog) => catalog.problem?.isOffline ?? false)));

/// The homepage as the admin arranged it, rebuilt when the shop or this shopper's own history changes.
final Provider<Homepage> homepageProvider = Provider((ref) {
  final catalog = ref.watch(catalogProvider);
  final interest = ref.watch(interestProvider);
  return Homepage(
    layout: catalog.layout,
    products: catalog.listed,
    collections: catalog.collections,
    reviews: catalog.reviews,
    sold: catalog.sold,
    views: interest.views,
    additions: interest.additions,
    recentIds: interest.recent,
  );
});

class CatalogNotifier extends Notifier<Catalog> {
  static const String _products = 'products';
  static const String _collections = 'collections';
  static const String _layout = 'homepage';
  static const String _coupons = 'coupons';
  static const String _reviews = 'reviews';
  static const String _sold = 'best_sellers';
  static const String _contact = 'contact';

  Future<void>? _running;

  @override
  Catalog build() {
    final store = ref.read(localStoreProvider);
    return Catalog(
      products: _readProducts(store.read(_products)),
      collections: _readCollections(store.read(_collections)),
      layout: Read.map(store.read(_layout)),
      coupons: _readCoupons(store.read(_coupons)),
      reviews: _readReviews(store.read(_reviews)),
      sold: _readSold(store.read(_sold)),
      contact: StoreContact.from(Read.map(store.read(_contact))),
      isLoading: true,
    );
  }

  static List<Product> _readProducts(Object? saved) => [for (final row in Read.maps(saved)) Product.fromRow(row)];
  static List<Collection> _readCollections(Object? saved) => [for (final row in Read.maps(saved)) Collection.fromRow(row)];
  static List<Coupon> _readCoupons(Object? saved) => [for (final row in Read.maps(saved)) Coupon.fromRow(row)];
  static List<Review> _readReviews(Object? saved) => [for (final row in Read.maps(saved)) Review.fromRow(row)];

  /// The server lists best sellers in order, without telling how many were sold.
  static Map<String, int> _readSold(Object? saved) {
    final ids = Read.texts(saved);
    return {for (final (index, id) in ids.indexed) id: ids.length - index};
  }

  /// Several screens may ask at the same moment; they share one round.
  Future<void> refresh() => _running ??= _load().whenComplete(() => _running = null);

  /// Loads the pieces only, for the last check before a payment.
  Future<List<Product>> loadProducts() async {
    await _loadProducts();
    return state.products;
  }

  Future<void> _load() async {
    state = state.copyWith(isLoading: true);
    // Best sellers come from the server, which can be slow to wake up. The shop doesn't wait for them.
    unawaited(_attempt(_loadSold));
    final problems = await Future.wait([_loadProducts, _loadCollections, _loadLayout, _loadCoupons, _loadReviews, _loadContact].map(_attempt));
    // One part that failed is no reason to call the phone offline: the others got through, and it is asked for again.
    final hasFailed = state.products.isEmpty || problems.every((problem) => problem != null);
    state = state.copyWith(isLoading: false, problem: () => hasFailed ? problems.nonNulls.firstOrNull : null);
  }

  Future<AppProblem?> _attempt(Future<void> Function() load) async {
    try {
      await load();
      return null;
    } on AppProblem catch (problem) {
      return problem;
    }
  }

  Future<List<Json>> _rows(String key, String query) async {
    final rows = await ref.read(apiProvider).rows(query);
    unawaited(ref.read(localStoreProvider).write(key, rows));
    return rows;
  }

  Future<void> _loadProducts() async {
    final rows = await _rows(_products, 'admin_product_catalog?select=${Product.columns}&order=created_at.desc');
    state = state.copyWith(products: _readProducts(rows));
  }

  Future<void> _loadCollections() async {
    final rows = await _rows(_collections, 'product_buckets?select=*&order=display_order.asc,created_at.asc');
    state = state.copyWith(collections: _readCollections(rows));
  }

  Future<void> _loadLayout() async {
    final rows = await ref.read(apiProvider).rows('homepage_layout?id=eq.published&select=*');
    final layout = Read.map(rows.firstOrNull?['layout_json']);
    if (layout.isEmpty) return;
    unawaited(ref.read(localStoreProvider).write(_layout, layout));
    state = state.copyWith(layout: layout);
  }

  Future<void> _loadContact() async {
    final rows = await ref.read(apiProvider).rows('shop_settings?id=eq.contact&select=value');
    final saved = Read.map(rows.firstOrNull?['value']);
    unawaited(ref.read(localStoreProvider).write(_contact, saved));
    state = state.copyWith(contact: StoreContact.from(saved));
  }

  Future<void> _loadCoupons() async {
    final rows = await _rows(_coupons, 'shop_coupons?select=*&order=created_at.desc');
    state = state.copyWith(coupons: _readCoupons(rows));
  }

  Future<void> _loadReviews() async {
    final rows = await _rows(_reviews, 'product_reviews?select=${Review.columns}&order=created_at.desc');
    state = state.copyWith(reviews: _readReviews(rows));
  }

  Future<void> _loadSold() async {
    final ids = await ref.read(apiProvider).get('/api/products/best-sellers');
    unawaited(ref.read(localStoreProvider).write(_sold, ids));
    state = state.copyWith(sold: _readSold(ids));
  }
}
