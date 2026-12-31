import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show ProviderListenable;

import '../../core/errors/app_problem.dart';
import '../../core/storage/secure_store.dart';
import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import '../models/account.dart';
import '../models/address.dart';
import '../models/bag_line.dart';
import '../models/session.dart';
import '../rules/bag_rules.dart' as rules;
import '../rules/merge_changes.dart';
import 'catalog.dart';
import 'preferences.dart';
import 'providers.dart';

/// Lists of an account that are changed on this phone and shared with the website.
enum AccountPart { bag, wishlist, addresses }

final NotifierProvider<CustomerNotifier, Account> customerProvider = NotifierProvider(CustomerNotifier.new);

/// The bag with today's prices and stock.
final Provider<List<BagLine>> bagProvider = Provider((ref) {
  final catalog = ref.watch(catalogProvider);
  return rules.checkBag(ref.watch(customerProvider.select((account) => account.bag)), catalog.products, catalog.coupons);
});
/// Not a provider of its own: a chain of three can't be brought up to date while a covered page comes back.
final ProviderListenable<int> bagCountProvider = bagProvider.select((bag) => bag.fold(0, (sum, line) => sum + line.qty));

/// The customer's own data. Changes show at once and are then saved in the shared database, as on the website.
/// A guest only has a bag, kept on this phone until they sign in.
class CustomerNotifier extends Notifier<Account> {
  static const String _guestBag = 'guest_bag';
  static const Duration _gatherFor = Duration(milliseconds: 500);

  Session? _session;

  /// The account as the server last had it.
  Account _synced = const Account();
  Set<AccountPart> _unsaved = {};
  int _revision = 0;
  Timer? _saveSoon;
  Future<void> _work = Future.value();

  @override
  Account build() {
    ref.onDispose(() => _saveSoon?.cancel());
    _session = ref.read(savedOnPhoneProvider).session;
    if (_session == null) return Account(bag: BagLine.listFrom(ref.read(localStoreProvider).read(_guestBag)));
    final saved = Read.map(ref.read(savedOnPhoneProvider).account);
    _synced = Account.fromRow(Read.map(saved['synced']));
    _unsaved = {for (final name in Read.texts(saved['unsaved'])) ?AccountPart.values.asNameMap()[name]};
    return Account.fromRow(Read.map(saved['account']));
  }

  /// The session ended. It tells this account itself, because the session also opens it.
  void becomeGuest() {
    if (_session == null) return;
    _session = null;
    _synced = const Account();
    _unsaved = {};
    _revision++;
    _saveSoon?.cancel();
    state = const Account();
  }

  /// Loads the account of someone who just signed in and brings their guest bag along.
  Future<void> open(Session session) async {
    final added = state.bag;
    final saved = await _fetch(session) ??
        Account(profile: Profile(firstName: session.firstName, lastName: session.lastName, email: session.email, country: 'India'));
    _session = session;
    _synced = saved;
    state = saved.copyWith(bag: rules.mergeBags(saved.bag, added));
    unawaited(ref.read(localStoreProvider).write(_guestBag, null));
    unawaited(_noteSignIn(session));
    if (added.isNotEmpty) _changed({AccountPart.bag});
    await _keep();
  }

  Future<void> _noteSignIn(Session session) async {
    try {
      await _patch(session, {'last_login': DateTime.now().toUtc().toIso8601String()});
    } on AppProblem catch (problem) {
      debugPrint('The sign-in time was not saved: ${problem.message}');
    }
  }

  Future<Account?> _fetch(Session session) async {
    final rows = await ref.read(apiProvider).rows('customer_accounts?id=eq.${Uri.encodeQueryComponent(session.userId)}&select=*');
    return rows.isEmpty ? null : Account.fromRow(rows.first);
  }

  /// Takes over changes made on the website, after sending the ones made here.
  Future<void> refresh() => _queue(() async {
        final session = _session;
        if (session == null) return;
        if (_unsaved.isNotEmpty) return _send();
        final revision = _revision;
        final account = await _fetch(session);
        if (account == null || revision != _revision || !identical(session, _session)) return;
        _synced = account;
        state = account;
        await _keep();
      });

  /// One thing at a time, so an older answer never lands on a newer one.
  Future<void> _queue(Future<void> Function() job) => _work = _work.then((_) async {
        try {
          await job();
        } on AppProblem catch (problem) {
          debugPrint('The account will be synchronised later: ${problem.message}');
        }
      });

  // ---- the bag ----

  void addToBag(BagLine line) {
    ref.read(interestProvider.notifier).added(line.productId, line.qty);
    _setBag((bag) => rules.addToBag(bag, line));
  }

  void removeFromBag(Iterable<String> keys) => _setBag((bag) => bag.where((line) => !keys.contains(line.key)).toList());

  /// Changing the size to one that is already in the bag joins the two lines.
  void replaceLine(String key, BagLine changed) => _setBag((bag) {
        final twin = bag.where((line) => line.key == changed.key && line.key != key).firstOrNull;
        return [
          for (final line in bag)
            if (line.key == key) twin == null ? changed : changed.copyWith(qty: changed.qty + twin.qty) else if (line.key != changed.key) line,
        ];
      });

  void putBack(BagLine line, int index) => _setBag((bag) => [...bag.take(index), line, ...bag.skip(index)]);

  void _setBag(List<BagLine> Function(List<BagLine> bag) change) {
    state = state.copyWith(bag: change(state.bag));
    if (_session == null) {
      unawaited(ref.read(localStoreProvider).write(_guestBag, [for (final line in state.bag) line.toJson()]));
    } else {
      _changed({AccountPart.bag});
    }
  }

  // ---- wishlist and addresses, for signed-in customers ----

  /// Answers whether it is on the wishlist now.
  bool toggleWish(String productId) {
    final isWished = state.wishlist.contains(productId);
    state = state.copyWith(wishlist: isWished ? state.wishlist.where((id) => id != productId).toList() : [productId, ...state.wishlist]);
    _changed({AccountPart.wishlist});
    return !isWished;
  }

  void setAddresses(List<Address> addresses) {
    state = state.copyWith(addresses: addresses);
    _changed({AccountPart.addresses});
  }

  // ---- profile and wallet, which need the server's yes ----

  Future<void> saveProfile(Profile profile) async {
    final session = _session;
    if (session == null) throw const AppProblem('Please sign in again.', isSignedOut: true);
    final fields = {'first_name': profile.firstName, 'last_name': profile.lastName, 'phone': profile.phone, 'gender': profile.gender, 'dob': profile.dob, 'country': profile.country};
    final isSaved = await _patch(session, fields);
    final copy = _tellServer(session, {
      'firstName': profile.firstName, 'lastName': profile.lastName, 'phone': profile.phone, 'gender': profile.gender, 'dob': profile.dob, 'country': profile.country, //
    });
    if (!isSaved && !await copy) throw const AppProblem('Your details could not be saved. Please check your connection, sign in again and retry.');
    _revision++;
    _synced = _synced.copyWith(profile: profile);
    state = state.copyWith(profile: profile);
    await _keep();
  }

  void showEmail(String email) {
    _synced = _synced.copyWith(profile: _synced.profile.copyWith(email: email));
    state = state.copyWith(profile: state.profile.copyWith(email: email));
    unawaited(_keep());
  }

  /// Answers the amount that was added.
  Future<double> redeemGiftCard(String code) async {
    final reply = Read.map(await ref.read(apiProvider).post('/api/wallet/redeem', {'code': code.trim().toUpperCase()}));
    showWallet(Read.number(reply['walletBalance']));
    unawaited(refresh());
    return Read.number(reply['amount']);
  }

  void showWallet(double balance) {
    _synced = _synced.copyWith(wallet: balance);
    state = state.copyWith(wallet: balance);
    unawaited(_keep());
  }

  // ---- saving ----

  void _changed(Set<AccountPart> parts) {
    _revision++;
    _unsaved = {..._unsaved, ...parts};
    unawaited(_keep());
    // Quick taps on + and - become one save.
    _saveSoon?.cancel();
    _saveSoon = Timer(_gatherFor, () => unawaited(_queue(_send)));
  }

  Future<void> _keep() async {
    if (_session == null) return;
    await ref.read(secureStoreProvider).write(SecureStore.account, {
      'account': state.toRow(),
      'synced': _synced.toRow(),
      'unsaved': [for (final part in _unsaved) part.name],
    });
  }

  Future<void> _send() async {
    while (_unsaved.isNotEmpty) {
      final session = _session;
      if (session == null) return;
      final parts = _unsaved;
      final revision = _revision;
      final remote = await _fetch(session) ?? _synced;
      if (!identical(session, _session)) return;
      final joined = _join(base: _synced, local: state, remote: remote, parts: parts);
      await _save(session, joined, parts);
      if (!identical(session, _session)) return;
      // Changes made while this was on its way are put on top, and go with the next round.
      state = _join(base: _synced, local: state, remote: joined, parts: AccountPart.values.toSet());
      _synced = joined;
      if (revision == _revision) _unsaved = {};
      await _keep();
    }
  }

  static Account _join({required Account base, required Account local, required Account remote, required Set<AccountPart> parts}) => remote.copyWith(
        bag: !parts.contains(AccountPart.bag)
            ? null
            : mergeChanges(base: base.bag, local: local.bag, remote: remote.bag, keyOf: (line) => line.key, contentOf: (line) => jsonEncode(line.toJson())),
        wishlist: !parts.contains(AccountPart.wishlist)
            ? null
            : mergeChanges(base: base.wishlist, local: local.wishlist, remote: remote.wishlist, keyOf: (id) => id, contentOf: (id) => id),
        addresses: !parts.contains(AccountPart.addresses)
            ? null
            : mergeChanges(base: base.addresses, local: local.addresses, remote: remote.addresses, keyOf: (address) => address.write(), contentOf: (address) => address.write()),
      );

  Future<bool> _patch(Session session, Json fields) async {
    final rows = await ref.read(apiProvider).change(
      'PATCH',
      'customer_accounts?id=eq.${Uri.encodeQueryComponent(session.userId)}&select=id',
      body: {...fields, 'updated_at': DateTime.now().toUtc().toIso8601String()},
    );
    return rows.isNotEmpty;
  }

  /// The server keeps its own copy of these details. It answers 401 when the session ended.
  Future<bool> _tellServer(Session session, Json fields) async {
    try {
      await ref.read(apiProvider).put('/api/customers/${Uri.encodeComponent(session.userId)}', fields);
      return true;
    } on AppProblem catch (problem) {
      debugPrint('The server\'s copy was not updated: ${problem.message}');
      return false;
    }
  }

  Future<void> _save(Session session, Account account, Set<AccountPart> parts) async {
    final bag = [for (final line in account.bag) line.toJson()];
    final addresses = [for (final address in account.addresses) address.write()];
    final isSaved = await _patch(session, {
      if (parts.contains(AccountPart.bag)) 'cart': bag,
      if (parts.contains(AccountPart.wishlist)) 'wishlist': account.wishlist,
      if (parts.contains(AccountPart.addresses)) 'addresses': addresses,
    });
    final copy = _tellServer(session, {
      if (parts.contains(AccountPart.bag)) 'cart': jsonEncode(bag),
      if (parts.contains(AccountPart.wishlist)) 'wishlist': jsonEncode(account.wishlist),
      if (parts.contains(AccountPart.addresses)) 'addresses': jsonEncode(addresses),
    });
    if (!isSaved && !await copy) throw AppProblem.unknown;
    if (isSaved) await _saveDetails(session, account, parts);
  }

  /// The admin panel reads these lists from tables of their own.
  Future<void> _saveDetails(Session session, Account account, Set<AccountPart> parts) async {
    final (id, now) = (session.userId, DateTime.now().toUtc().toIso8601String());
    if (parts.contains(AccountPart.bag)) {
      await _replaceRows('user_cart_items', id, [
        for (final line in account.bag)
          {
            'id': '${id}_${line.productId}_${line.selectedSize}', 'user_id': id, 'product_id': line.productId, 'selected_size': line.selectedSize, //
            'qty': line.qty, 'name': line.name, 'price': formatMoney(line.price), 'image': line.image, 'house': line.house, 'updated_at': now,
          },
      ]);
    }
    if (parts.contains(AccountPart.wishlist)) {
      await _replaceRows('user_wishlists', id, [
        for (final productId in account.wishlist) {'id': '${id}_$productId', 'user_id': id, 'product_id': productId, 'created_at': now},
      ]);
    }
    if (parts.contains(AccountPart.addresses)) {
      await _replaceRows('user_addresses', id, [
        for (final (index, address) in account.addresses.indexed)
          {'id': '${id}_addr_$index', 'user_id': id, 'address_data': jsonDecode(address.write()), 'is_default': index == 0, 'updated_at': now},
      ]);
    }
  }

  Future<void> _replaceRows(String table, String userId, List<Json> rows) async {
    final api = ref.read(apiProvider);
    await api.change('DELETE', '$table?user_id=eq.${Uri.encodeQueryComponent(userId)}', prefer: 'return=minimal');
    if (rows.isNotEmpty) await api.change('POST', table, body: rows, prefer: 'resolution=merge-duplicates,return=minimal');
  }
}
