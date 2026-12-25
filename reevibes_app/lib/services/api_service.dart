import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';
import 'session_store.dart';

/// Centralized API Service for communicating with the ReeVibes Spring Boot Backend.
class ApiService {
  ApiService._();
  static final ApiService instance = ApiService._();

  final http.Client _client = http.Client();

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        if (SessionStore.instance.token != null)
          'Authorization': 'Bearer ${SessionStore.instance.token}',
      };

  /// Sends JSON and always answers with `success` and, on failure, a `message` to show.
  Future<Map<String, dynamic>> _send(String method, String path, [Map<String, dynamic>? body]) async {
    try {
      final request = http.Request(method, Uri.parse('${AppConfig.backendUrl}$path'))
        ..headers.addAll(_headers);
      if (body != null) request.body = jsonEncode(body);
      final response = await http.Response.fromStream(
        await _client.send(request).timeout(const Duration(seconds: 30)),
      );
      final decoded = response.body.isEmpty ? null : jsonDecode(response.body);
      final data = decoded is Map ? Map<String, dynamic>.from(decoded) : <String, dynamic>{};
      final success = response.statusCode >= 200 && response.statusCode < 300;
      return {
        ...data,
        'success': success,
        if (!success) 'message': data['message'] ?? 'Something went wrong. Please try again.',
      };
    } on Exception catch (e) {
      debugPrint('$method $path failed: $e');
      return {'success': false, 'message': 'We could not reach the server. Please check your connection.'};
    }
  }

  /// Fetch backend sync version number
  Future<int?> fetchSyncVersion() async {
    try {
      final response = await _client
          .get(Uri.parse('${AppConfig.backendUrl}/api/sync/version'), headers: _headers)
          .timeout(const Duration(seconds: 5));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data is Map && data.containsKey('version')) {
          return (data['version'] as num).toInt();
        }
      }
    } catch (e) {
      debugPrint('Error fetching sync version: $e');
    }
    return null;
  }

  /// Fetch all products from vendor catalog
  Future<List<Map<String, dynamic>>?> fetchProducts() async {
    try {
      final response = await _client
          .get(Uri.parse('${AppConfig.backendUrl}/api/vendors/products'), headers: _headers)
          .timeout(const Duration(seconds: 10));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data is List) {
          return List<Map<String, dynamic>>.from(data.map((e) => Map<String, dynamic>.from(e)));
        }
      }
    } catch (e) {
      debugPrint('Error fetching products from API: $e');
    }
    return null;
  }

  /// Fetch product buckets / collections
  Future<List<Map<String, dynamic>>?> fetchBuckets() async {
    try {
      final response = await _client
          .get(Uri.parse('${AppConfig.backendUrl}/api/buckets'), headers: _headers)
          .timeout(const Duration(seconds: 8));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data is List) {
          return List<Map<String, dynamic>>.from(data.map((e) => Map<String, dynamic>.from(e)));
        }
      }
    } catch (e) {
      debugPrint('Error fetching buckets: $e');
    }
    return null;
  }

  /// Fetch homepage layout JSON
  Future<Map<String, dynamic>?> fetchHomepageLayout() async {
    try {
      final response = await _client
          .get(Uri.parse('${AppConfig.backendUrl}/api/homepage-layout'), headers: _headers)
          .timeout(const Duration(seconds: 8));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data is List && data.isNotEmpty) {
          final pub = data.firstWhere(
            (l) => l['id'] == 'published',
            orElse: () => data.first,
          );
          if (pub != null && pub['layoutJson'] != null) {
            final jsonStr = pub['layoutJson'].toString();
            if (jsonStr.isNotEmpty) {
              return Map<String, dynamic>.from(jsonDecode(jsonStr));
            }
          }
        }
      }
    } catch (e) {
      debugPrint('Error fetching homepage layout: $e');
    }
    return null;
  }

  /// Fetch user profile / customer data from backend
  Future<Map<String, dynamic>?> fetchCustomer(String userIdOrEmail) async {
    try {
      final response = await _client
          .get(Uri.parse('${AppConfig.backendUrl}/api/customers'), headers: _headers)
          .timeout(const Duration(seconds: 8));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data is List) {
          final target = userIdOrEmail.toLowerCase().trim();
          for (var c in data) {
            if (c is Map) {
              final id = c['id']?.toString().toLowerCase();
              final email = c['email']?.toString().toLowerCase();
              if (id == target || email == target || 'usr-$id' == target || id == 'usr-$target') {
                return Map<String, dynamic>.from(c);
              }
            }
          }
        }
      }
    } catch (e) {
      debugPrint('Error fetching customer record: $e');
    }
    return null;
  }

  /// Update the customer's own record (profile, addresses, cart, wishlist, lastLogin)
  Future<bool> syncCustomerRecord(Map<String, dynamic> customerData) async {
    try {
      final id = customerData['id']?.toString();
      if (id != null && id.isNotEmpty) {
        final updateResponse = await _client
            .put(
              Uri.parse('${AppConfig.backendUrl}/api/customers/$id'),
              headers: _headers,
              body: jsonEncode(customerData),
            )
            .timeout(const Duration(seconds: 8));

        if (updateResponse.statusCode == 200) {
          return true;
        }
      }

      return false;
    } catch (e) {
      debugPrint('Error syncing customer record: $e');
      return false;
    }
  }

  /// Fetch orders from backend
  Future<List<Map<String, dynamic>>?> fetchOrders() async {
    try {
      final response = await _client
          .get(Uri.parse('${AppConfig.backendUrl}/api/orders'), headers: _headers)
          .timeout(const Duration(seconds: 10));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data is List) {
          return List<Map<String, dynamic>>.from(data.map((e) => Map<String, dynamic>.from(e)));
        }
      }
    } catch (e) {
      debugPrint('Error fetching orders: $e');
    }
    return null;
  }

  /// Create new order on backend. The server picks the id and checks the payment.
  Future<Map<String, dynamic>> createOrder(Map<String, dynamic> orderPayload) =>
      _send('POST', '/api/orders', orderPayload);

  /// Create Razorpay order ID on backend
  Future<Map<String, dynamic>?> createRazorpayOrder(double amountInINR, {String? receipt}) async {
    try {
      final amountInPaise = (amountInINR * 100).round();
      final body = {
        'amount': amountInPaise,
        'currency': 'INR',
        'receipt': receipt ?? 'rec_${DateTime.now().millisecondsSinceEpoch}',
      };

      final response = await _client
          .post(
            Uri.parse('${AppConfig.backendUrl}/api/create-order'),
            headers: _headers,
            body: jsonEncode(body),
          )
          .timeout(const Duration(seconds: 10));

      if (response.statusCode == 200) {
        return Map<String, dynamic>.from(jsonDecode(response.body));
      }
    } catch (e) {
      debugPrint('Error creating Razorpay order: $e');
    }
    return null;
  }

  /// Verify Razorpay payment signature on backend
  Future<bool> verifyRazorpayPayment({
    required String razorpayPaymentId,
    required String razorpayOrderId,
    required String razorpaySignature,
  }) async {
    try {
      final body = {
        'razorpay_payment_id': razorpayPaymentId,
        'razorpay_order_id': razorpayOrderId,
        'razorpay_signature': razorpaySignature,
      };

      final response = await _client
          .post(
            Uri.parse('${AppConfig.backendUrl}/api/verify-payment'),
            headers: _headers,
            body: jsonEncode(body),
          )
          .timeout(const Duration(seconds: 10));

      if (response.statusCode == 200) {
        final resMap = jsonDecode(response.body);
        return resMap['status'] == 'success';
      }
    } catch (e) {
      debugPrint('Error verifying Razorpay payment: $e');
    }
    return false;
  }

  /// Fetch active coupons from backend
  Future<List<Map<String, dynamic>>?> fetchCoupons() async {
    try {
      final response = await _client
          .get(Uri.parse('${AppConfig.backendUrl}/api/coupons'), headers: _headers)
          .timeout(const Duration(seconds: 8));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data is List) {
          return List<Map<String, dynamic>>.from(data.map((e) => Map<String, dynamic>.from(e)));
        }
      }
    } catch (e) {
      debugPrint('Error fetching coupons: $e');
    }
    return null;
  }

  /// Fetch product reviews
  Future<List<Map<String, dynamic>>?> fetchReviews() async {
    try {
      final response = await _client
          .get(Uri.parse('${AppConfig.backendUrl}/api/reviews'), headers: _headers)
          .timeout(const Duration(seconds: 8));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data is List) {
          return List<Map<String, dynamic>>.from(data.map((e) => Map<String, dynamic>.from(e)));
        }
      }
    } catch (e) {
      debugPrint('Error fetching reviews: $e');
    }
    return null;
  }

  /// Submit new product review
  Future<bool> submitReview(Map<String, dynamic> reviewPayload) async {
    try {
      final response = await _client
          .post(
            Uri.parse('${AppConfig.backendUrl}/api/reviews'),
            headers: _headers,
            body: jsonEncode(reviewPayload),
          )
          .timeout(const Duration(seconds: 8));

      return response.statusCode == 200 || response.statusCode == 201;
    } catch (e) {
      debugPrint('Error submitting review: $e');
      return false;
    }
  }

  /// Fetch return requests
  Future<List<Map<String, dynamic>>?> fetchReturns() async {
    try {
      final response = await _client
          .get(Uri.parse('${AppConfig.backendUrl}/api/returns'), headers: _headers)
          .timeout(const Duration(seconds: 8));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data is List) {
          return List<Map<String, dynamic>>.from(data.map((e) => Map<String, dynamic>.from(e)));
        }
      }
    } catch (e) {
      debugPrint('Error fetching returns: $e');
    }
    return null;
  }

  /// Submit return request
  Future<bool> createReturn(Map<String, dynamic> returnPayload) async {
    try {
      final response = await _client
          .post(
            Uri.parse('${AppConfig.backendUrl}/api/returns'),
            headers: _headers,
            body: jsonEncode(returnPayload),
          )
          .timeout(const Duration(seconds: 8));

      return response.statusCode == 200 || response.statusCode == 201;
    } catch (e) {
      debugPrint('Error submitting return request: $e');
      return false;
    }
  }

  // ─── AUTHENTICATION & EMAIL OTP ENDPOINTS ─────────────────
  /// Single-use proofs returned after a correct code, by email.
  final Map<String, String> _emailProofs = {};

  static String _clean(String email) => email.toLowerCase().trim();

  /// Send Email OTP (type: "SIGNUP" or "FORGOT_PASSWORD")
  Future<Map<String, dynamic>> sendOtp(String email, String type) =>
      _send('POST', '/api/auth/send-otp', {'email': _clean(email), 'type': type});

  /// Verify Email OTP
  Future<Map<String, dynamic>> verifyOtp(String email, String otp) async {
    final result = await _send('POST', '/api/auth/verify-otp', {'email': _clean(email), 'otp': otp.trim()});
    final proof = result['verificationToken'];
    if (result['success'] == true && proof is String) _emailProofs[_clean(email)] = proof;
    return result;
  }

  /// Create the account of an email that was just verified
  Future<Map<String, dynamic>> signUpBackend(String name, String email, String password) async {
    return _startSession(await _send('POST', '/api/auth/signup', {
      'name': name,
      'email': _clean(email),
      'password': password,
      'verificationToken': _emailProofs.remove(_clean(email)),
    }));
  }

  /// Sign in user on Spring Boot backend
  Future<Map<String, dynamic>> signInBackend(String email, String password) async =>
      _startSession(await _send('POST', '/api/auth/signin', {'email': _clean(email), 'password': password}));

  /// Exchange a verified Supabase (Google) session for a backend session
  Future<Map<String, dynamic>> signInWithSupabaseToken(String accessToken) async =>
      _startSession(await _send('POST', '/api/auth/supabase', {'accessToken': accessToken}));

  Future<Map<String, dynamic>> _startSession(Map<String, dynamic> result) async {
    final token = result['token'];
    final user = result['user'];
    if (result['success'] == true && token is String && user is Map) {
      await SessionStore.instance.save(token: token, userId: user['userId'].toString());
    }
    return result;
  }

  /// End the session on the server and on this device
  Future<void> logout() async {
    if (SessionStore.instance.token != null) await _send('POST', '/api/auth/logout');
    await SessionStore.instance.clear();
  }

  /// Trigger Forgot Password OTP
  Future<Map<String, dynamic>> forgotPassword(String email) => sendOtp(email, 'FORGOT_PASSWORD');

  /// Reset Password of an email that was just verified
  Future<Map<String, dynamic>> resetPassword(String email, String password, String confirmPassword) {
    return _send('POST', '/api/auth/reset-password', {
      'email': _clean(email),
      'password': password,
      'confirmPassword': confirmPassword,
      'verificationToken': _emailProofs.remove(_clean(email)),
    });
  }

  /// Redeem a gift card or voucher; the server decides what it is worth
  Future<Map<String, dynamic>> redeemWalletCode(String code) =>
      _send('POST', '/api/wallet/redeem', {'code': code});

  /// Delete the signed-in customer's own account
  Future<Map<String, dynamic>> deleteCustomer(String userId) => _send('DELETE', '/api/customers/$userId');

  /// Cancel an order on backend
  Future<bool> cancelOrder(String orderId) async {
    final result = await _send('POST', '/api/orders/$orderId/cancel');
    return result['success'] == true;
  }

  /// Submit a return request on backend
  Future<bool> submitReturnRequest(Map<String, dynamic> payload) async {
    try {
      final response = await _client
          .post(
            Uri.parse('${AppConfig.backendUrl}/api/returns'),
            headers: _headers,
            body: jsonEncode(payload),
          )
          .timeout(const Duration(seconds: 8));
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (e) {
      debugPrint('Error submitting return request: $e');
      return false;
    }
  }

  /// Fetch return requests from backend
  Future<List<Map<String, dynamic>>?> fetchReturnRequests() async {
    try {
      final response = await _client
          .get(Uri.parse('${AppConfig.backendUrl}/api/returns'), headers: _headers)
          .timeout(const Duration(seconds: 8));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data is List) {
          return List<Map<String, dynamic>>.from(data.map((e) => Map<String, dynamic>.from(e)));
        }
      }
    } catch (e) {
      debugPrint('Error fetching return requests: $e');
    }
    return null;
  }

  /// Change the signed-in customer's email to one that was just verified
  Future<Map<String, dynamic>> changeEmail(String newEmail) {
    return _send('PUT', '/api/customers/change-email', {
      'newEmail': _clean(newEmail),
      'verificationToken': _emailProofs.remove(_clean(newEmail)),
    });
  }
}
