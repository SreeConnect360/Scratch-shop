import 'dart:math';
import 'package:flutter/material.dart';
import '../models/cart_item.dart';
import '../models/product.dart';
import '../models/coupon.dart';
import '../repositories/cart_repository.dart';
import '../services/haptic_service.dart';
import '../services/api_service.dart';
import '../services/session_store.dart';

/// Provider for managing Cart items, quantity updates, promo coupons, and price calculations.
class CartProvider extends ChangeNotifier {
  List<CartItem> _items = [];
  List<CartItem> get items => _items;

  Coupon? _appliedCoupon;
  Coupon? get appliedCoupon => _appliedCoupon;

  /// Whose bag this is; null when signed out.
  String? _userId;

  /// Whether the bag in the account is part of [_items]. Until then saving there would wipe what the website added.
  bool _hasAccountBag = false;

  /// Counts the customer's changes, so that a slow answer never undoes them.
  int _changes = 0;
  Future<void> _loading = Future.value();
  late final AppLifecycleListener _lifecycle;

  CartProvider() {
    // The bag may have changed on the website while the app was in the background.
    _lifecycle = AppLifecycleListener(onResume: loadCartForUser);
    loadCartForUser();
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  Future<void> loadCartForUser() => _loading = _loadCart();

  /// Loads the bag of a customer who signs in and empties it when they sign out.
  void followSession({required bool isSignedIn}) {
    final userId = isSignedIn ? SessionStore.instance.userId : null;
    if (userId == _userId) return;
    userId == null ? clearSession() : loadCartForUser();
  }

  Future<void> _loadCart() async {
    await SessionStore.instance.load();
    final userId = SessionStore.instance.userId;
    if (userId == null) return CartRepository.instance.clearCache();
    if (userId != _userId) {
      _userId = userId;
      _hasAccountBag = false;
    }
    final changes = _changes;
    final saved = await CartRepository.instance.fetchSaved(userId);
    if (_userId != userId || _changes != changes) return;
    if (saved != null) {
      _items = saved;
      _hasAccountBag = true;
    } else if (_items.isEmpty) {
      _items = CartRepository.instance.readCached();
    }
    notifyListeners();
    if (_items.isNotEmpty) await refresh();
  }

  /// Saves the bag. When the account could not be read before, its bag is added first instead of overwritten.
  Future<void> _save() async {
    final userId = _userId;
    if (!_hasAccountBag && userId != null) {
      final saved = await CartRepository.instance.fetchSaved(userId);
      if (_userId != userId) return;
      if (saved != null) {
        _items = [..._items, ...saved.where((item) => !_items.any(item.isSamePiece))];
        _hasAccountBag = true;
      }
    }
    await CartRepository.instance.saveCart(_items, onlyHere: !_hasAccountBag);
  }

  /// Brings the bag to today's prices and drops a coupon that no longer works, as the server does.
  Future<void> refresh() async {
    final (products, coupons) = await (ApiService.instance.fetchProducts(), ApiService.instance.fetchCoupons()).wait;
    if (products != null) {
      final byId = {for (final product in products) product['id']?.toString(): product};
      _items = _items.map((item) {
        final latest = byId[item.product.id];
        // Without the list of coupons the discount can't be checked, so the price stays as it was.
        if (latest == null || (item.couponCode.isNotEmpty && coupons == null)) return item;
        final coupon = coupons == null ? null : _findCoupon(coupons, item.couponCode);
        return item.priced(Product.fromJson(latest), coupon?.problem == null ? coupon : null);
      }).toList();
    }
    if (coupons != null && _appliedCoupon != null) {
      final latest = _findCoupon(coupons, _appliedCoupon!.code);
      _appliedCoupon = latest?.problem == null ? latest : null;
    }
    notifyListeners();
  }

  static Coupon? _findCoupon(List<Map<String, dynamic>> coupons, String code) =>
      coupons.map(Coupon.fromJson).where((coupon) => coupon.code == code).firstOrNull;

  void clearSession() {
    _changes++;
    _items = [];
    _userId = null;
    _hasAccountBag = false;
    _appliedCoupon = null;
    notifyListeners();
  }

  int get itemCount => _items.fold(0, (sum, item) => sum + item.quantity);

  double get subtotal => _items.fold(0.0, (sum, item) => sum + item.totalPrice);

  /// What the coupon takes off the pieces it applies to.
  double get discountAmount {
    final coupon = _appliedCoupon;
    if (coupon == null) return 0.0;
    final eligible = _items.where((item) => coupon.fits(item.product)).fold(0.0, (sum, item) => sum + item.totalPrice);
    return coupon.takenOff(eligible);
  }

  /// Shipping is free, so nothing is added.
  double get grandTotal => max(0, subtotal - discountAmount);

  Future<void> addToCart(Product product, {String? size, String? color, int quantity = 1}) async {
    // Right after signing in, the bag from the account comes first.
    await _loading;
    _changes++;
    final selectedSize = size ?? (product.sizes.isNotEmpty ? product.sizes.first : 'M');
    final selectedColor = color ?? (product.colors.isNotEmpty ? product.colors.first : 'Black');

    final added = CartItem(
      id: 'cart_${DateTime.now().millisecondsSinceEpoch}',
      product: product,
      quantity: quantity,
      selectedSize: selectedSize,
      selectedColor: selectedColor,
    );
    final existingIndex = _items.indexWhere(added.isSamePiece);

    if (existingIndex >= 0) {
      final existing = _items[existingIndex];
      _items[existingIndex] = existing.copyWith(product: product, quantity: existing.quantity + quantity);
    } else {
      _items.add(added);
    }

    await HapticService.instance.mediumImpact();
    notifyListeners();
    await _save();
    notifyListeners();
  }

  Future<void> updateQuantity(String cartItemId, int newQuantity) async {
    final index = _items.indexWhere((i) => i.id == cartItemId);
    if (index >= 0) {
      _changes++;
      if (newQuantity <= 0) {
        _items.removeAt(index);
      } else {
        _items[index].quantity = newQuantity;
      }
      await HapticService.instance.lightTap();
      notifyListeners();
      await _save();
      notifyListeners();
    }
  }

  Future<void> removeFromCart(String cartItemId) async {
    _changes++;
    _items.removeWhere((i) => i.id == cartItemId);
    await HapticService.instance.lightTap();
    notifyListeners();
    await _save();
    notifyListeners();
  }

  /// Applies a store coupon. Returns why it can't be used, or null when it was applied.
  Future<String?> applyCoupon(String code) async {
    final problem = await _tryCoupon(code.trim().toUpperCase());
    if (problem == null) {
      await HapticService.instance.successNotification();
      notifyListeners();
    } else {
      await HapticService.instance.errorNotification();
    }
    return problem;
  }

  Future<String?> _tryCoupon(String code) async {
    final coupons = await ApiService.instance.fetchCoupons();
    if (coupons == null) return 'Coupons could not be checked. Please try again.';
    final coupon = _findCoupon(coupons, code);
    if (coupon == null) return 'Invalid coupon code.';
    if (coupon.problem != null) return coupon.problem;
    if (!_items.any((item) => coupon.fits(item.product))) return 'This coupon does not apply to the items in your bag.';
    _appliedCoupon = coupon;
    return null;
  }

  void removeCoupon() {
    _appliedCoupon = null;
    notifyListeners();
  }

  Future<void> clearCart() async {
    _changes++;
    _items = [];
    _appliedCoupon = null;
    notifyListeners();
    await CartRepository.instance.saveCart(_items);
  }
}
