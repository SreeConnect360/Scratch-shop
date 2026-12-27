import 'dart:convert';
import 'package:flutter/foundation.dart';
import '../models/cart_item.dart';
import '../services/cache_service.dart';
import '../services/session_store.dart';
import '../services/api_service.dart';

/// Keeps the customer's bag on this device and in their account, where the website reads and writes it too.
class CartRepository {
  static final CartRepository instance = CartRepository._();
  CartRepository._();

  static const String _cartCacheKey = 'reevibes_user_cart';

  /// The bag in the customer's account, or null when the account could not be reached.
  Future<List<CartItem>?> fetchSaved(String userId) async {
    final customer = await ApiService.instance.fetchCustomer(userId);
    if (customer == null) return null;
    final saved = customer['cart']?.toString() ?? '';
    if (saved.isEmpty) return [];
    try {
      final items = CartItem.listFromJson(jsonDecode(saved) as List);
      await _cache(items);
      return items;
    } catch (e) {
      debugPrint('Saved bag could not be read: $e');
      return null;
    }
  }

  /// The bag as this device last knew it.
  List<CartItem> readCached() {
    try {
      final cached = CacheService.instance.getJson(_cartCacheKey);
      return cached is List ? CartItem.listFromJson(cached) : [];
    } catch (e) {
      debugPrint('Cached bag could not be read: $e');
      return [];
    }
  }

  /// Saves on this device and, unless [onlyHere], in the customer's account.
  Future<void> saveCart(List<CartItem> items, {bool onlyHere = false}) async {
    await _cache(items);
    final userId = SessionStore.instance.userId;
    if (userId == null || onlyHere) return;
    await ApiService.instance.syncCustomerRecord({'id': userId, 'cart': jsonEncode(_lines(items))});
  }

  Future<void> clearCache() => CacheService.instance.deleteKey(_cartCacheKey);

  Future<void> _cache(List<CartItem> items) => CacheService.instance.putJson(_cartCacheKey, _lines(items));

  static List<Map<String, dynamic>> _lines(List<CartItem> items) => items.map((item) => item.toJson()).toList();
}
