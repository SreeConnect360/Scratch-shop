import 'dart:convert';
import 'package:flutter/foundation.dart';
import '../models/order.dart';
import '../models/cart_item.dart';
import '../models/address.dart';
import '../services/session_store.dart';
import '../services/cache_service.dart';
import '../services/api_service.dart';

/// Repository for creating, fetching, and tracking Orders via Spring Boot backend.
class OrderRepository {
  static final OrderRepository instance = OrderRepository._();
  OrderRepository._();

  static const String _ordersCacheKey = 'reevibes_user_orders';
  static const int _paidOrderAttempts = 3;

  Future<List<Order>> fetchOrders() async {
    try {
      await SessionStore.instance.load();
      if (SessionStore.instance.token == null) return [];
      // The server only returns the signed-in customer's orders.
      final userOrders = await ApiService.instance.fetchOrders();
      if (userOrders != null) {
        final parsed = userOrders.map((i) => Order.fromJson(i)).toList();
        parsed.sort((a, b) => b.createdAt.compareTo(a.createdAt));

        await CacheService.instance.putJson(_ordersCacheKey, userOrders);
        return parsed;
      }
    } catch (e) {
      debugPrint('Error fetching orders from Spring Boot backend (reading cache): $e');
    }

    final cached = CacheService.instance.getJson(_ordersCacheKey);
    if (cached != null && cached is List) {
      return cached.map((i) => Order.fromJson(Map<String, dynamic>.from(i))).toList();
    }

    return [];
  }

  Future<Order> createOrder({
    required List<CartItem> items,
    required double totalAmount,
    required double discountAmount,
    required Address shippingAddress,
    required String paymentMethod,
    String? razorpayPaymentId,
    String? razorpayOrderId,
    String? razorpaySignature,
  }) async {
    final formattedAddr = '${shippingAddress.fullName}, ${shippingAddress.phone}, ${shippingAddress.streetAddress}, ${shippingAddress.city}, ${shippingAddress.state} - ${shippingAddress.zipCode}';
    final isPaidOnline = razorpayPaymentId != null;
    final payload = {
      'itemsJson': jsonEncode(items.map(_orderLine).toList()),
      'total': totalAmount,
      'address': formattedAddr,
      'paymentMethod': paymentMethod,
      'walletAmountUsed': 0,
      'razorpayAmountPaid': isPaidOnline ? totalAmount : 0,
      'razorpayPaymentId': razorpayPaymentId,
      'razorpayOrderId': razorpayOrderId,
      'razorpaySignature': razorpaySignature,
    };

    var result = await ApiService.instance.createOrder(payload);
    // One payment can only make one order, so a paid order is safe to send again.
    for (var retry = 1; isPaidOnline && result['success'] != true && retry < _paidOrderAttempts; retry++) {
      await Future<void>.delayed(Duration(seconds: retry * 2));
      result = await ApiService.instance.createOrder(payload);
    }
    if (result['success'] != true) throw OrderException(result['message'].toString());
    return Order.fromJson(result);
  }

  /// The cart line plus the fields the store's stock and shipping code reads.
  static Map<String, dynamic> _orderLine(CartItem item) => {
        ...item.toJson(),
        'productId': item.product.id,
        'name': item.product.name,
        'price': item.product.price,
        'image': item.product.primaryImage,
        'qty': item.quantity,
        'selectedSize': item.selectedSize,
      };
}

/// The store refused an order; [message] can be shown to the customer.
class OrderException implements Exception {
  const OrderException(this.message);
  final String message;
}
