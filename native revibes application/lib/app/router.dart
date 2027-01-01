import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../data/rules/shop_filter.dart';
import '../features/account/coupons_page.dart';
import '../features/account/profile_page.dart';
import '../features/addresses/addresses_page.dart';
import '../features/authentication/forgot_password_page.dart';
import '../features/authentication/login_page.dart';
import '../features/authentication/register_page.dart';
import '../features/categories/browse_page.dart';
import '../features/checkout/checkout_page.dart';
import '../features/checkout/order_placed_page.dart';
import '../features/collections/collections_page.dart';
import '../features/home/shell.dart';
import '../features/home/shop_frame.dart';
import '../features/info/about_page.dart';
import '../features/info/contact_page.dart';
import '../features/info/policy_pages.dart';
import '../features/notifications/notifications_page.dart';
import '../features/orders/invoice_page.dart';
import '../features/orders/order_page.dart';
import '../features/orders/orders_page.dart';
import '../features/products/product_page.dart';
import '../features/returns/returns_page.dart';
import '../features/search/search_page.dart';
import '../features/wishlist/wishlist_page.dart';
import '../shared/widgets/states.dart';
import 'navigation.dart';

final GlobalKey<NavigatorState> navigatorKey = GlobalKey();

GoRouter buildRouter({String start = '/'}) => GoRouter(
      navigatorKey: navigatorKey,
      initialLocation: start,
      errorBuilder: (_, _) => const NotFoundPage(),
      routes: [
        GoRoute(path: '/', builder: (_, state) => Shell(tab: ShopTab.of(state.uri.queryParameters['tab']))),
        GoRoute(path: '/browse', builder: (_, state) => BrowsePage(start: ShopFilter.fromSearch(state.uri.queryParameters))),
        GoRoute(path: '/search', builder: (_, _) => const SearchPage()),
        GoRoute(path: '/collections', builder: (_, _) => const CollectionsPage()),
        GoRoute(path: '/product/:id', builder: (_, state) => ProductPage(wanted: state.pathParameters['id']!, from: state.extra is String ? state.extra! as String : '')),
        GoRoute(path: '/wishlist', builder: (_, _) => const WishlistPage()),
        GoRoute(
          path: '/checkout',
          // The pieces travel along in memory; without them there is nothing to pay for.
          redirect: (_, state) => state.extra is CheckoutStart ? null : '/?tab=bag',
          builder: (_, state) => CheckoutPage(start: state.extra! as CheckoutStart),
        ),
        GoRoute(
          path: '/order-placed',
          redirect: (_, state) => state.extra is PlacedOrder ? null : '/orders',
          builder: (_, state) => OrderPlacedPage(placed: state.extra! as PlacedOrder),
        ),
        GoRoute(path: '/orders', builder: (_, _) => const OrdersPage()),
        GoRoute(path: '/orders/:id', builder: (_, state) => OrderPage(id: state.pathParameters['id']!)),
        GoRoute(path: '/orders/:id/invoice', builder: (_, state) => InvoicePage(orderId: state.pathParameters['id']!)),
        GoRoute(path: '/my-returns', builder: (_, _) => const ReturnsPage()),
        GoRoute(path: '/coupons', builder: (_, _) => const CouponsPage()),
        GoRoute(path: '/addresses', builder: (_, _) => const AddressesPage()),
        GoRoute(path: '/profile', builder: (_, _) => const ProfilePage()),
        GoRoute(path: '/notifications', builder: (_, _) => const NotificationsPage()),
        GoRoute(path: '/login', builder: (_, _) => const LoginPage()),
        GoRoute(path: '/register', builder: (_, _) => const RegisterPage()),
        GoRoute(path: '/forgot-password', builder: (_, state) => ForgotPasswordPage(email: state.extra is String ? state.extra! as String : '')),
        GoRoute(path: '/about', builder: (_, _) => const AboutPage()),
        GoRoute(path: '/contact', builder: (_, _) => const ContactPage()),
        for (final policy in Policy.values) GoRoute(path: '/${policy.name}', builder: (_, _) => PolicyPage(policy)),
      ],
    );

class NotFoundPage extends StatelessWidget {
  const NotFoundPage({super.key});

  @override
  Widget build(BuildContext context) => ShopFrame(
        hasBar: false,
        appBar: AppBar(),
        body: Center(
          child: SingleChildScrollView(child: Notice(
            icon: Icons.explore_off_outlined,
            title: 'This page does not exist',
            text: 'The address may be mistyped, or the page has moved. The shop is still here.',
            button: 'Go to the shop',
            onPressed: () => context.go('/'),
            second: 'Search',
            onSecond: () => context.openPage('/search'),
          )),
        ),
      );
}
